use gio::prelude::*;

use crate::Sender;

pub fn observe(out: Sender) -> [gio::Settings; 3] {
    let interface = gio::Settings::new("org.gnome.desktop.interface");
    let access = gio::Settings::new("org.gnome.desktop.a11y.interface");
    let desktop = gio::Settings::new("com.lantharos.luft");
    let publish = move |settings: &gio::Settings, key: &str| match key {
        "color-scheme" => out.send("porcelain.dark", &(settings.string(key) == "prefer-dark")),
        "text-scaling-factor" => out.send("porcelain.scale", &settings.double(key)),
        "high-contrast" => out.send("porcelain.contrast", &settings.boolean(key)),
        "rounded-window-corners" => out.send("porcelain.square", &!settings.boolean(key)),
        _ => {}
    };
    for (settings, key) in [
        (&interface, "color-scheme"),
        (&interface, "text-scaling-factor"),
        (&access, "high-contrast"),
        (&desktop, "rounded-window-corners"),
    ] {
        publish(settings, key);
        settings.connect_changed(Some(key), publish.clone());
    }
    [interface, access, desktop]
}
