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
                "Only the desktop portal may ask to install launchers",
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
        let site = if option::<u32>(&options, "launcher_type") == Some(2) {
            option::<String>(&options, "target")
                .and_then(|url| glib::Uri::parse(&url, glib::UriFlags::NONE).ok())
                .and_then(|uri| uri.host())
                .map(|host| host.to_string())
                .unwrap_or_default()
        } else {
            String::new()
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
