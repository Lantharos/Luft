use gio::prelude::*;

pub const APPEARANCE: &str = "org.freedesktop.appearance";
pub const INTERFACE: &str = "org.gnome.desktop.interface";
pub const A11Y_INTERFACE: &str = "org.gnome.desktop.a11y.interface";
pub const KESTREL: &str = "com.lantharos.kestrel";
pub const PEN: &str = "com.lantharos.kestrel.pen";
pub const PEN_HAND: &str = "pen-hand";
pub const APP_VISIBLE_KESTREL_KEYS: [&str; 2] = ["rounded-window-corners", "app-lines"];

pub const SHARED: [&str; 9] = [
    "org.gnome.desktop.a11y",
    A11Y_INTERFACE,
    "org.gnome.desktop.calendar",
    "org.gnome.desktop.input-sources",
    INTERFACE,
    "org.gnome.desktop.peripherals.mouse",
    "org.gnome.desktop.privacy",
    "org.gnome.desktop.sound",
    "org.gnome.desktop.wm.preferences",
];

pub fn open(id: &str) -> Option<gio::Settings> {
    gio::SettingsSchemaSource::default()?.lookup(id, true)?;
    Some(gio::Settings::new(id))
}

pub fn keys(settings: &gio::Settings) -> Vec<String> {
    settings
        .settings_schema()
        .map(|schema| schema.list_keys().into_iter().map(String::from).collect())
        .unwrap_or_default()
}

pub fn has_key(settings: &gio::Settings, key: &str) -> bool {
    settings
        .settings_schema()
        .is_some_and(|schema| schema.has_key(key))
}

pub fn matches(namespace: &str, patterns: &[String]) -> bool {
    patterns.is_empty()
        || patterns.iter().any(|pattern| {
            pattern.is_empty()
                || pattern == namespace
                || pattern
                    .strip_suffix('*')
                    .is_some_and(|prefix| namespace.starts_with(prefix))
        })
}
