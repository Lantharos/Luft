mod choices;
mod gtk;
mod printers;

use std::collections::HashMap;
use std::os::fd::AsFd;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use luft_dbus_macros::introspect;
use luft_i18n::t;
use zbus::message::Header;
use zbus::{Connection, fdo, interface};
use zbus::{Fd, ObjectPath, OwnedFd};

use super::apps::app_name;
use super::{ENDED, Options, Response, SUCCESS, option, owned};
use crate::L10N;
use crate::context::Context;
use crate::request::while_open;
use choices::Choices;

const TOKEN_LIFETIME: Duration = Duration::from_secs(300);
const SETTINGS_APP: &str = "com.lantharos.settings";

struct Job {
    app_id: String,
    printer: String,
    description: String,
    options: Options,
    by_hand: bool,
}

struct Dialog<'a> {
    app_id: &'a str,
    preferences: Options,
    pages: Vec<&'static str>,
    ranges_need_support: bool,
    layout: bool,
    accept_label: String,
}

pub struct Print {
    context: Context,
    prepared: Arc<Mutex<HashMap<u32, Job>>>,
}

impl Print {
    pub fn new(context: &Context) -> Self {
        Self {
            context: context.clone(),
            prepared: Arc::default(),
        }
    }

    async fn choose(
        &self,
        handle: &ObjectPath<'_>,
        dialog: Dialog<'_>,
    ) -> (u32, Option<(Choices, String)>) {
        let printers = printers::list(&self.context.connection).await;
        let options = Options::from([
            ("pages".into(), owned(dialog.pages)),
            (
                "ranges_need_support".into(),
                owned(dialog.ranges_need_support),
            ),
            ("layout".into(), owned(dialog.layout)),
            ("accept_label".into(), owned(dialog.accept_label)),
        ]);
        let preferences = dialog.preferences;
        let (key, app_id, listed) = (handle.as_str(), dialog.app_id, &printers);
        let asked = self.context.shell.answer(|dialogs| async move {
            dialogs
                .choose_print(key, app_id, listed, &preferences, &options)
                .await
        });
        let Some((response, chosen)) = while_open(&self.context, handle, asked).await else {
            return (ENDED, None);
        };
        let choices = (response == SUCCESS)
            .then(|| Choices::read(&chosen))
            .flatten();
        let Some(choices) = choices else {
            return (if response == SUCCESS { ENDED } else { response }, None);
        };
        let description = printers
            .iter()
            .find(|printer| option::<String>(printer, "name").as_deref() == Some(&choices.printer))
            .and_then(|printer| option::<String>(printer, "description"))
            .unwrap_or_else(|| choices.printer.clone());
        (SUCCESS, Some((choices, description)))
    }

    fn remember(&self, job: Job) -> u32 {
        let mut prepared = self.prepared.lock().expect("prepared print jobs");
        let mut token = 0;
        while token == 0 || prepared.contains_key(&token) {
            token = rand_token();
        }
        prepared.insert(token, job);
        let forget = self.prepared.clone();
        tokio::spawn(async move {
            tokio::time::sleep(TOKEN_LIFETIME).await;
            forget.lock().expect("prepared print jobs").remove(&token);
        });
        token
    }

    fn take(&self, app_id: &str, token: u32) -> Option<Job> {
        let mut prepared = self.prepared.lock().expect("prepared print jobs");
        prepared.get(&token).filter(|job| job.app_id == app_id)?;
        prepared.remove(&token)
    }

    async fn submit(&self, handle: &ObjectPath<'_>, document: &OwnedFd, job: &Job) -> u32 {
        if !job.by_hand {
            return self.send(document, job, job.options.clone()).await;
        }
        let document = match rewindable(document) {
            Ok(document) => document,
            Err(error) => {
                eprintln!("Couldn't keep the document to print both sides: {error}");
                return ENDED;
            }
        };
        let mut single = job.options.clone();
        single.insert("copies".into(), owned(1_i32));
        for _ in 0..option::<i32>(&job.options, "copies").unwrap_or(1) {
            let printed = self.both_sides(handle, &document, job, &single).await;
            if printed != SUCCESS {
                return printed;
            }
        }
        SUCCESS
    }

    async fn both_sides(
        &self,
        handle: &ObjectPath<'_>,
        document: &OwnedFd,
        job: &Job,
        options: &Options,
    ) -> u32 {
        for (side, pages) in ["odd", "even"].into_iter().enumerate() {
            if side == 1 {
                let (key, printer) = (handle.as_str(), job.description.as_str());
                let asked = self
                    .context
                    .shell
                    .answer(|dialogs| async move { dialogs.turn_pages(key, printer).await });
                match while_open(&self.context, handle, asked).await {
                    Some(SUCCESS) => {}
                    Some(response) => return response,
                    None => return ENDED,
                }
            }
            rustix::fs::seek(document, rustix::fs::SeekFrom::Start(0)).expect("a memfd seeks");
            let printed = self.send(document, job, one_side(options, pages)).await;
            if printed != SUCCESS {
                return printed;
            }
        }
        SUCCESS
    }

    async fn send(&self, document: &OwnedFd, job: &Job, options: Options) -> u32 {
        let from = app_name(&self.context.gio, &job.app_id).await;
        let title = match &from {
            Some(app) => t!(L10N, "print-job-name-from-app", appName = app.as_str()),
            None => t!(L10N, "print-job-name"),
        };
        let submitted = printers::submit(
            &self.context.connection,
            &job.printer,
            Fd::from(document),
            &title,
            &options,
        )
        .await;
        match submitted {
            Ok(_) => SUCCESS,
            Err(error) => {
                eprintln!("Couldn't print on {}: {error}", job.printer);
                notify_failure(&self.context.connection, &job.description, from.as_deref()).await;
                ENDED
            }
        }
    }
}

fn rewindable(document: &OwnedFd) -> std::io::Result<OwnedFd> {
    let copy = rustix::fs::memfd_create("print", rustix::fs::MemfdFlags::CLOEXEC)?;
    let mut kept = std::fs::File::from(copy);
    let mut source = std::fs::File::from(document.as_fd().try_clone_to_owned()?);
    std::io::copy(&mut source, &mut kept)?;
    Ok(std::os::fd::OwnedFd::from(kept).into())
}

fn one_side(options: &Options, pages: &'static str) -> Options {
    let mut side = options.clone();
    side.insert("page-set".into(), owned(pages));
    side
}

fn rand_token() -> u32 {
    let mut bytes = [0; 4];
    rustix::rand::getrandom(&mut bytes, rustix::rand::GetRandomFlags::empty())
        .expect("random bytes");
    u32::from_ne_bytes(bytes)
}

fn accept_label(options: &Options) -> String {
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

async fn notify_failure(connection: &Connection, printer: &str, app: Option<&str>) {
    let body = match app {
        Some(app) => t!(
            L10N,
            "print-failed-from-app",
            printer = printer,
            appName = app
        ),
        None => t!(L10N, "print-failed", printer = printer),
    };
    let hints = HashMap::from([("desktop-entry", owned(SETTINGS_APP))]);
    let shown = connection
        .call_method(
            Some("org.freedesktop.Notifications"),
            "/org/freedesktop/Notifications",
            Some("org.freedesktop.Notifications"),
            "Notify",
            &(
                "",
                0u32,
                "printer-error-symbolic",
                t!(L10N, "print-failed-title"),
                body,
                Vec::<&str>::new(),
                hints,
                -1i32,
            ),
        )
        .await;
    if let Err(error) = shown {
        eprintln!("Couldn't tell that printing failed: {error}");
    }
}

#[introspect]
#[interface(name = "org.freedesktop.impl.portal.Print")]
impl Print {
    #[allow(clippy::too_many_arguments)]
    async fn prepare_print(
        &self,
        handle: ObjectPath<'_>,
        app_id: &str,
        _parent_window: &str,
        _title: &str,
        settings: Options,
        page_setup: Options,
        options: Options,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<Response> {
        self.context.allow(&header).await?;
        let mut pages = vec!["all"];
        if option::<bool>(&options, "has_current_page").unwrap_or(false) {
            pages.push("current");
        }
        if option::<bool>(&options, "has_selected_pages").unwrap_or(false) {
            pages.push("selection");
        }
        pages.push("ranges");
        let dialog = Dialog {
            app_id,
            preferences: gtk::preferences(&settings, &page_setup),
            pages,
            ranges_need_support: false,
            layout: true,
            accept_label: accept_label(&options),
        };
        let (response, chosen) = self.choose(&handle, dialog).await;
        let Some((choices, description)) = chosen else {
            return Ok((response, Options::new()));
        };
        let token = self.remember(Job {
            app_id: app_id.to_owned(),
            printer: choices.printer.clone(),
            description,
            options: choices.job(true),
            by_hand: choices.by_hand(),
        });
        Ok((
            SUCCESS,
            Options::from([
                ("settings".into(), owned(gtk::settings(&choices, &settings))),
                (
                    "page-setup".into(),
                    owned(gtk::page_setup(&choices, &page_setup)),
                ),
                ("token".into(), owned(token)),
            ]),
        ))
    }

    #[allow(clippy::too_many_arguments)]
    async fn print(
        &self,
        handle: ObjectPath<'_>,
        app_id: &str,
        _parent_window: &str,
        _title: &str,
        document: OwnedFd,
        options: Options,
        #[zbus(header)] header: Header<'_>,
    ) -> fdo::Result<Response> {
        self.context.allow(&header).await?;
        if let Some(job) = self.take(app_id, option(&options, "token").unwrap_or(0)) {
            return Ok((self.submit(&handle, &document, &job).await, Options::new()));
        }
        let dialog = Dialog {
            app_id,
            preferences: Options::new(),
            pages: vec!["all", "ranges"],
            ranges_need_support: true,
            layout: false,
            accept_label: String::new(),
        };
        let (response, chosen) = self.choose(&handle, dialog).await;
        let Some((choices, description)) = chosen else {
            return Ok((response, Options::new()));
        };
        let job = Job {
            app_id: app_id.to_owned(),
            printer: choices.printer.clone(),
            description,
            options: choices.job(false),
            by_hand: choices.by_hand(),
        };
        Ok((self.submit(&handle, &document, &job).await, Options::new()))
    }
}
