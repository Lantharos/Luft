use std::collections::HashMap;

use gio::glib::Variant;

const GTK_SETTINGS: &str = "org.gtk.Settings";
const PATH: &str = "/org/gtk/Settings";
const TIMESTAMP: &str = "FontconfigTimestamp";

pub fn follow(
    connection: &gio::DBusConnection,
    changed: impl Fn() + 'static,
) -> gio::SignalSubscription {
    connection.subscribe_to_signal(
        None,
        Some("org.freedesktop.DBus.Properties"),
        Some("PropertiesChanged"),
        Some(PATH),
        Some(GTK_SETTINGS),
        gio::DBusSignalFlags::NONE,
        move |signal| {
            let Some((_, properties, invalidated)) =
                signal
                    .parameters
                    .get::<(String, HashMap<String, Variant>, Vec<String>)>()
            else {
                return;
            };
            if properties.contains_key(TIMESTAMP)
                || invalidated.iter().any(|name| name == TIMESTAMP)
            {
                changed();
            }
        },
    )
}
