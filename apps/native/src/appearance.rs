use gio::prelude::*;
use serde_json::json;

use crate::Sender;

const CORNERS: &str = "rounded-window-corners";

/// Says whether windows have square corners, now and each time that changes.
pub fn corners(publish: impl Fn(bool) + 'static) -> gio::Settings {
    let desktop = gio::Settings::new("com.lantharos.luft");
    let tell = move |settings: &gio::Settings, _: &str| publish(!settings.boolean(CORNERS));
    tell(&desktop, CORNERS);
    desktop.connect_changed(Some(CORNERS), tell);
    desktop
}

pub fn observe(out: Sender) -> [gio::Settings; 3] {
    let interface = gio::Settings::new("org.gnome.desktop.interface");
    let access = gio::Settings::new("org.gnome.desktop.a11y.interface");
    let look = {
        let (out, interface, access) = (out.clone(), interface.clone(), access.clone());
        move || {
            let dark = interface.string("color-scheme") == "prefer-dark";
            out.send(
                "adler.look",
                &json!({
                    "scheme": if dark { "dark" } else { "light" },
                    "contrast": access.boolean("high-contrast"),
                    "textScale": interface.double("text-scaling-factor"),
                }),
            );
        }
    };
    look();
    for (settings, key) in [
        (&interface, "color-scheme"),
        (&interface, "text-scaling-factor"),
        (&access, "high-contrast"),
    ] {
        let look = look.clone();
        settings.connect_changed(Some(key), move |_, _| look());
    }
    [
        interface,
        access,
        corners(move |square| out.send("kontur.square", &square)),
    ]
}
