mod choices;
mod gtk;
mod jobs;
mod printers;

use std::os::fd::OwnedFd;
use std::rc::Rc;

use gio::glib::{self, Variant};
use gio::prelude::*;
use luft_i18n::Localizer;
use serde::Serialize;

use super::{answer, roof};
use crate::portal::{CANCELLED, ENDED, Results, SUCCESS, option, unknown};
use choices::Choices;
use gtk::Preferences;
use jobs::{Job, Jobs};
use printers::Printer;

pub const INTERFACE: &str = "org.freedesktop.impl.portal.Print";
pub const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Print">
  <method name="PreparePrint">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
    <arg type="a{sv}" direction="in"/><arg type="a{sv}" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="Print">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
    <arg type="h" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
</interface></node>"#;

static L10N: Localizer = luft_i18n::localizer!("locales", ["portal"]);

type Prepared = (
    glib::variant::ObjectPath,
    String,
    String,
    String,
    Results,
    Results,
    Results,
);
type Printed = (
    glib::variant::ObjectPath,
    String,
    String,
    String,
    glib::variant::Handle,
    Results,
);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Dialog<'a> {
    app_name: Option<String>,
    accept_label: String,
    printers: &'a [Printer],
    preferences: Preferences,
    pages: Vec<&'static str>,
    ranges_need_support: bool,
    layout: bool,
}

pub struct Print {
    connection: gio::DBusConnection,
    jobs: Rc<Jobs>,
}

impl Print {
    pub fn new(connection: gio::DBusConnection) -> Self {
        Self {
            jobs: Rc::new(Jobs::new(connection.clone())),
            connection,
        }
    }

    pub fn call(&self, method: &str, parameters: &Variant, invocation: gio::DBusMethodInvocation) {
        match method {
            "PreparePrint" => {
                let Some((handle, app_id, _, _, settings, page_setup, options)) =
                    parameters.get::<Prepared>()
                else {
                    return unknown(invocation, method);
                };
                let (connection, jobs) = (self.connection.clone(), self.jobs.clone());
                answer(invocation, async move {
                    let mut pages = vec!["all"];
                    if option::<bool>(&options, "has_current_page").unwrap_or(false) {
                        pages.push("current");
                    }
                    if option::<bool>(&options, "has_selected_pages").unwrap_or(false) {
                        pages.push("selection");
                    }
                    pages.push("ranges");
                    let printers = printers::list(&connection).await;
                    let dialog = Dialog {
                        app_name: jobs::app_name(&app_id),
                        accept_label: accept_label(&options),
                        printers: &printers,
                        preferences: gtk::preferences(&settings, &page_setup),
                        pages,
                        ranges_need_support: false,
                        layout: true,
                    };
                    let (choices, description) =
                        match choose(&connection, handle.as_str(), &dialog).await {
                            Ok(chosen) => chosen,
                            Err(response) => return (response, Results::new()),
                        };
                    let token = jobs.remember(Job {
                        app_id,
                        printer: choices.printer.clone(),
                        description,
                        options: choices.job(true),
                        by_hand: choices.by_hand(),
                    });
                    (
                        SUCCESS,
                        Results::from([
                            (
                                "settings".into(),
                                gtk::settings(&choices, &settings).to_variant(),
                            ),
                            (
                                "page-setup".into(),
                                gtk::page_setup(&choices, &page_setup).to_variant(),
                            ),
                            ("token".into(), token.to_variant()),
                        ]),
                    )
                });
            }
            "Print" => {
                let Some((handle, app_id, _, _, index, options)) = parameters.get::<Printed>()
                else {
                    return unknown(invocation, method);
                };
                let document = invocation
                    .message()
                    .unix_fd_list()
                    .and_then(|documents| documents.get(index.0).ok());
                let (connection, jobs) = (self.connection.clone(), self.jobs.clone());
                answer(invocation, async move {
                    let Some(document) = document else {
                        return (ENDED, Results::new());
                    };
                    (
                        print(
                            &connection,
                            &jobs,
                            handle.as_str(),
                            app_id,
                            document,
                            &options,
                        )
                        .await,
                        Results::new(),
                    )
                });
            }
            _ => unknown(invocation, method),
        }
    }
}

async fn print(
    connection: &gio::DBusConnection,
    jobs: &Jobs,
    handle: &str,
    app_id: String,
    document: OwnedFd,
    options: &Results,
) -> u32 {
    if let Some(job) = jobs.take(&app_id, option(options, "token").unwrap_or(0)) {
        return jobs.submit(handle, document, &job).await;
    }
    let printers = printers::list(connection).await;
    let dialog = Dialog {
        app_name: jobs::app_name(&app_id),
        accept_label: String::new(),
        printers: &printers,
        preferences: Preferences::default(),
        pages: vec!["all", "ranges"],
        ranges_need_support: true,
        layout: false,
    };
    let (choices, description) = match choose(connection, handle, &dialog).await {
        Ok(chosen) => chosen,
        Err(response) => return response,
    };
    let job = Job {
        app_id,
        printer: choices.printer.clone(),
        description,
        options: choices.job(false),
        by_hand: choices.by_hand(),
    };
    jobs.submit(handle, document, &job).await
}

async fn choose(
    connection: &gio::DBusConnection,
    handle: &str,
    dialog: &Dialog<'_>,
) -> Result<(Choices, String), u32> {
    let details = serde_json::to_string(dialog).map_err(|_| ENDED)?;
    let reply = roof::ask(
        connection,
        handle,
        "ChoosePrint",
        (handle, details).to_variant(),
        "(s)",
    )
    .await
    .map_err(|error| {
        eprintln!("luft-portal: couldn't ask how to print: {error}");
        ENDED
    })?;
    let (chosen,) = reply.get::<(String,)>().ok_or(ENDED)?;
    if chosen.is_empty() {
        return Err(CANCELLED);
    }
    let choices: Choices = serde_json::from_str(&chosen).map_err(|error| {
        eprintln!("luft-portal: Roof answered the print dialog with something else: {error}");
        ENDED
    })?;
    let description = dialog
        .printers
        .iter()
        .find(|printer| printer.name == choices.printer)
        .map_or_else(
            || choices.printer.clone(),
            |printer| printer.description.clone(),
        );
    Ok((choices, description))
}

fn accept_label(options: &Results) -> String {
    let label = option::<String>(options, "accept_label").unwrap_or_default();
    let mut plain = String::with_capacity(label.len());
    let mut characters = label.chars();
    while let Some(character) = characters.next() {
        match character {
            '_' => plain.extend(characters.next()),
            other => plain.push(other),
        }
    }
    plain
}
