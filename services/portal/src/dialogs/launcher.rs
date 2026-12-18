use super::roof;
use crate::portal::{self, CANCELLED, ENDED, Results, SUCCESS, option, respond};
use gio::glib::{self, Variant};
use gio::prelude::*;

pub const INTERFACE: &str = "org.freedesktop.impl.portal.DynamicLauncher";
pub const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.DynamicLauncher">
 <method name="PrepareInstall"><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="in"/><arg type="a{sv}" direction="in"/><arg type="u" direction="out"/><arg type="a{sv}" direction="out"/></method>
 <method name="RequestInstallToken"><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/><arg type="u" direction="out"/></method>
 <property name="SupportedLauncherTypes" type="u" access="read"/>
 <property name="version" type="u" access="read"/>
</interface></node>"#;

fn site(options: &Results) -> Option<String> {
    match options
        .get("launcher_type")
        .map_or(Some(1), Variant::get::<u32>)?
    {
        1 => Some(String::new()),
        2 => {
            let target = option::<String>(options, "target")?;
            let uri = glib::Uri::parse(&target, glib::UriFlags::NONE).ok()?;
            let host = uri.host().filter(|name| !name.is_empty())?;
            if !matches!(uri.scheme().as_str(), "http" | "https") || uri.userinfo().is_some() {
                return None;
            }
            Some(
                glib::Uri::join(
                    glib::UriFlags::NONE,
                    Some(&uri.scheme()),
                    None,
                    Some(&host),
                    uri.port(),
                    "",
                    None,
                    None,
                )
                .to_string(),
            )
        }
        _ => None,
    }
}

pub fn call(
    connection: &gio::DBusConnection,
    method: &str,
    parameters: &Variant,
    invocation: gio::DBusMethodInvocation,
) {
    let bus = connection.clone();
    let args = parameters.clone();
    let token = method == "RequestInstallToken";
    glib::spawn_future_local(async move {
        if !portal::trusted(&bus, &invocation).await {
            return invocation.return_dbus_error(
                "org.freedesktop.DBus.Error.AccessDenied",
                &luft_i18n::t!(crate::L10N, "portal-access-denied"),
            );
        }
        if token {
            let trusted = args.child_get::<String>(0) == "com.lantharos.schelf";
            return invocation
                .return_value(Some(&(if trusted { SUCCESS } else { ENDED },).to_variant()));
        }
        let (handle, app, _, name, icon, options) = args
            .get::<(
                glib::variant::ObjectPath,
                String,
                String,
                String,
                Variant,
                Results,
            )>()
            .unwrap();
        if gio::Icon::deserialize(&icon).is_none() {
            return respond(invocation, ENDED, Results::new());
        }
        let Some(site) = site(&options) else {
            return respond(invocation, ENDED, Results::new());
        };
        let editable = option::<bool>(&options, "editable_name").unwrap_or(true);
        let request = handle.as_str();
        let answer = roof::ask(
            &bus,
            request,
            "AddLauncher",
            (request, app, name.as_str(), site, editable).to_variant(),
            "(s)",
        )
        .await;
        let Ok(reply) = answer else {
            return respond(invocation, ENDED, Results::new());
        };
        let chosen = reply.child_get::<String>(0);
        if chosen.trim().is_empty() {
            return respond(invocation, CANCELLED, Results::new());
        }
        let name = if editable { chosen.trim() } else { &name };
        respond(
            invocation,
            SUCCESS,
            Results::from([
                ("name".into(), name.to_variant()),
                ("icon".into(), icon.to_variant()),
            ]),
        );
    });
}
