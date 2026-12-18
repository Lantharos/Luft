use gio::glib::{self, Variant};
use gio::prelude::*;

use crate::portal::{DESKTOP, PATH, Results};

const GTK: &str = "org.gtk.Notifications";
const GTK_PATH: &str = "/org/gtk/Notifications";
const INTERFACE: &str = "org.freedesktop.impl.portal.Notification";
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Notification">
  <method name="AddNotification"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/></method>
  <method name="RemoveNotification"><arg type="s" direction="in"/><arg type="s" direction="in"/></method>
  <signal name="ActionInvoked"><arg type="s"/><arg type="s"/><arg type="s"/><arg type="av"/></signal>
  <property name="SupportedOptions" type="a{sv}" access="read"/>
  <property name="version" type="u" access="read"/>
</interface></node>"#;

pub fn register(connection: &gio::DBusConnection) -> anyhow::Result<gio::SignalSubscription> {
    let info = gio::DBusNodeInfo::for_xml(XML)?
        .lookup_interface(INTERFACE)
        .unwrap();
    connection
        .register_object(PATH, &info)
        .method_call(|bus, _, _, _, method, parameters, invocation| {
            let method = method.to_owned();
            glib::spawn_future_local(async move {
                if !crate::portal::trusted(&bus, &invocation).await {
                    invocation.return_dbus_error(
                        "org.freedesktop.DBus.Error.AccessDenied",
                        &luft_i18n::t!(crate::L10N, "portal-access-denied"),
                    );
                    return;
                }
                let fds = match method.as_str() {
                    "AddNotification" => invocation.message().unix_fd_list(),
                    _ => None,
                };
                match bus
                    .call_with_unix_fd_list_future(
                        Some(GTK),
                        GTK_PATH,
                        GTK,
                        &method,
                        Some(&parameters),
                        None,
                        gio::DBusCallFlags::NONE,
                        -1,
                        fds.as_ref(),
                    )
                    .await
                {
                    Ok(_) => invocation.return_value(None),
                    Err(error) => invocation.return_gerror(error),
                }
            });
        })
        .property(|_, _, _, _, name| {
            if name == "version" {
                2u32.to_variant()
            } else {
                Results::new().to_variant()
            }
        })
        .build()?;
    let bus = connection.clone();
    Ok(connection.subscribe_to_signal(
        Some(GTK),
        Some(GTK),
        Some("ActionInvoked"),
        Some(GTK_PATH),
        None,
        gio::DBusSignalFlags::NONE,
        move |signal| {
            let Some((app, id, action, target, platform)) =
                signal
                    .parameters
                    .get::<(String, String, String, Vec<Variant>, Results)>()
            else {
                return;
            };
            if !gio::Application::id_is_valid(&app) {
                return;
            }
            let path = format!("/{}", app.replace('.', "/").replace('-', "_"));
            bus.call(
                Some(&app),
                &path,
                "org.freedesktop.Application",
                "Activate",
                Some(&(platform,).to_variant()),
                None,
                gio::DBusCallFlags::NONE,
                -1,
                gio::Cancellable::NONE,
                |_| {},
            );
            let _ = bus.emit_signal(
                Some(DESKTOP),
                PATH,
                INTERFACE,
                "ActionInvoked",
                Some(&(app, id, action, target).to_variant()),
            );
        },
    ))
}
