use std::path::PathBuf;

use gio::glib::{self, Variant};
use gio::prelude::*;

use super::{answer, roof};
use crate::portal::{CANCELLED, ENDED, Results, SUCCESS, option, unknown};

pub const INTERFACE: &str = "org.freedesktop.impl.portal.AppChooser";
pub const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.AppChooser">
  <method name="ChooseApplication">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
    <arg type="as" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="UpdateChoices">
    <arg type="o" direction="in"/><arg type="as" direction="in"/>
  </method>
</interface></node>"#;

type Asked = (
    glib::variant::ObjectPath,
    String,
    String,
    Vec<String>,
    Results,
);

pub fn call(
    connection: &gio::DBusConnection,
    method: &str,
    parameters: &Variant,
    invocation: gio::DBusMethodInvocation,
) {
    match method {
        "ChooseApplication" => {
            let Some((handle, _, _, choices, options)) = parameters.get::<Asked>() else {
                return unknown(invocation, method);
            };
            let connection = connection.clone();
            answer(invocation, async move {
                let details = (
                    option::<String>(&options, "last_choice").unwrap_or_default(),
                    file_name(&options),
                    kind(&options),
                );
                let chosen = roof::ask(
                    &connection,
                    handle.as_str(),
                    "ChooseApplication",
                    (handle.as_str(), choices, details).to_variant(),
                    "(s)",
                )
                .await;
                match chosen.map(|reply| reply.get::<(String,)>()) {
                    Ok(Some((choice,))) if !choice.is_empty() => (
                        SUCCESS,
                        Results::from([("choice".into(), choice.to_variant())]),
                    ),
                    Ok(_) => (CANCELLED, Results::new()),
                    Err(error) => {
                        eprintln!("luft-portal: couldn't ask for an app: {error}");
                        (ENDED, Results::new())
                    }
                }
            });
        }
        "UpdateChoices" => {
            let Some((handle, choices)) =
                parameters.get::<(glib::variant::ObjectPath, Vec<String>)>()
            else {
                return unknown(invocation, method);
            };
            roof::update(
                connection,
                "UpdateChoices",
                (handle.as_str(), choices).to_variant(),
            );
            invocation.return_value(None);
        }
        _ => unknown(invocation, method),
    }
}

fn file_name(options: &Results) -> String {
    let named = option::<String>(options, "filename")
        .filter(|filename| !filename.is_empty())
        .map(PathBuf::from);
    let linked = || {
        option::<String>(options, "uri")
            .filter(|uri| !uri.is_empty())
            .and_then(|uri| gio::File::for_uri(&uri).basename())
    };
    named
        .or_else(linked)
        .and_then(|path| {
            path.file_name()
                .map(|name| name.to_string_lossy().into_owned())
        })
        .unwrap_or_default()
}

fn kind(options: &Results) -> String {
    option::<String>(options, "content_type")
        .filter(|kind| !kind.is_empty())
        .map(|kind| gio::content_type_get_description(&kind).into())
        .unwrap_or_default()
}
