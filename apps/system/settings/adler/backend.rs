use std::collections::BTreeMap;

use gio::prelude::*;
use serde_json::{Map, Value};

use crate::Sender;

#[path = "../desktop/src/gsettings/value.rs"]
mod value;
#[path = "wallpaper.rs"]
mod wallpaper;

struct Scope {
    id: &'static str,
    schema: &'static str,
    keys: &'static [&'static str],
}

const SCOPES: &[Scope] = &[
    Scope {
        id: "luft",
        schema: "com.lantharos.luft",
        keys: &[
            "dark-schedule",
            "accent",
            "accent-color",
            "pure-black",
            "rounded-window-corners",
            "app-icon-style",
            "lock-screen-date",
            "lock-screen-transition",
            "lock-screen-clock",
            "taskbar-shown",
            "taskbar-show-pinned",
            "taskbar-badges",
            "taskbar-displays",
            "taskbar-windows-per-display",
            "window-tiling",
            "tiling-layout",
            "tiling-gaps",
            "board",
            "shake-to-find-pointer",
            "favorite-apps",
        ],
    },
    Scope {
        id: "interface",
        schema: "org.gnome.desktop.interface",
        keys: &[
            "color-scheme",
            "clock-format",
            "text-scaling-factor",
            "cursor-size",
            "locate-pointer",
            "enable-animations",
        ],
    },
    Scope {
        id: "background",
        schema: "org.gnome.desktop.background",
        keys: &["picture-uri", "picture-uri-dark"],
    },
    Scope {
        id: "desktop",
        schema: "com.lantharos.luft.desktop",
        keys: &[
            "icons",
            "home",
            "trash",
            "drives",
            "network",
            "arrangement",
            "sort",
            "size",
        ],
    },
    Scope {
        id: "glass",
        schema: "com.lantharos.luft.glass",
        keys: &["material", "blurs", "wallpaper-on-power-saver"],
    },
    Scope {
        id: "sounds",
        schema: "com.lantharos.luft.sounds",
        keys: &[
            "notifications",
            "devices",
            "volume-feedback",
            "screenshots",
            "recording",
            "sign-in",
            "keyboard",
        ],
    },
    Scope {
        id: "mouse",
        schema: "org.gnome.desktop.peripherals.mouse",
        keys: &["left-handed", "natural-scroll"],
    },
    Scope {
        id: "touchpad",
        schema: "org.gnome.desktop.peripherals.touchpad",
        keys: &["tap-to-click", "natural-scroll", "disable-while-typing"],
    },
    Scope {
        id: "keyboard",
        schema: "org.gnome.desktop.peripherals.keyboard",
        keys: &["repeat"],
    },
    Scope {
        id: "typing",
        schema: "org.gnome.desktop.a11y.keyboard",
        keys: &["stickykeys-enable", "slowkeys-enable", "bouncekeys-enable"],
    },
    Scope {
        id: "seeing",
        schema: "org.gnome.desktop.a11y.interface",
        keys: &["high-contrast", "reduced-motion"],
    },
    Scope {
        id: "access",
        schema: "org.gnome.desktop.a11y.applications",
        keys: &[
            "screen-reader-enabled",
            "screen-magnifier-enabled",
            "screen-keyboard-enabled",
        ],
    },
    Scope {
        id: "privacy",
        schema: "org.gnome.desktop.privacy",
        keys: &[
            "disable-camera",
            "disable-microphone",
            "remember-recent-files",
        ],
    },
    Scope {
        id: "location",
        schema: "org.gnome.system.location",
        keys: &["enabled"],
    },
    Scope {
        id: "screensaver",
        schema: "org.gnome.desktop.screensaver",
        keys: &["lock-enabled"],
    },
];

impl Scope {
    fn observe(&'static self, out: Sender) -> gio::Settings {
        let settings = gio::Settings::new(self.schema);
        let publish = move |settings: &gio::Settings| {
            let values: Map<_, _> = self
                .keys
                .iter()
                .map(|&key| {
                    let value = match key {
                        "picture-uri" | "picture-uri-dark" => {
                            let file = gio::File::for_uri(&settings.string(key));
                            Value::from(
                                file.path()
                                    .and_then(|p| p.into_os_string().into_string().ok()),
                            )
                        }
                        _ => value::to_json(&settings.value(key)),
                    };
                    (key.to_owned(), value)
                })
                .collect();
            out.send(self.id, &values);
        };
        publish(&settings);
        settings.connect_changed(None, move |settings, key| {
            if self.keys.contains(&key) {
                publish(settings);
            }
        });
        settings
    }
}

type Groups = BTreeMap<&'static str, gio::Settings>;

fn update(groups: &Groups, json: &str) -> Option<()> {
    let changes: Map<String, Value> = serde_json::from_str(json).ok()?;
    let mut writes = Vec::new();
    for (name, input) in &changes {
        let (id, key) = name.split_once('.')?;
        let scope = SCOPES
            .iter()
            .find(|s| s.id == id && s.keys.contains(&key))?;
        if id == "background" || matches!(key, "favorite-apps" | "clock-format") {
            return None;
        }
        let settings = &groups[scope.id];
        let spec = settings.settings_schema()?.key(key);
        let value = value::from_json(input, &spec.value_type()).ok()?;
        if !spec.range_check(&value) || !settings.is_writable(key) {
            return None;
        }
        writes.push((settings, key, value));
    }
    for (settings, key, value) in writes {
        settings.set_value(key, &value).ok()?;
    }
    Some(())
}

pub fn start(out: Sender) -> impl FnMut(&str, &str) + 'static {
    let source = gio::SettingsSchemaSource::default().expect("desktop settings schemas");
    let ready = SCOPES.iter().all(|s| {
        source
            .lookup(s.schema, true)
            .is_some_and(|schema| s.keys.iter().all(|key| schema.has_key(key)))
    });
    let mut groups = Groups::new();
    let library = wallpaper::library();
    if ready {
        for scope in SCOPES {
            groups.insert(scope.id, scope.observe(out.clone()));
        }
        out.send("wallpapers", &library);
    }
    out.send("settings.ready", &ready);
    move |topic, json| {
        if !ready {
            return;
        }
        let result = match topic {
            "settings.change" => update(&groups, json),
            "settings.wallpaper" => {
                wallpaper::choose(&groups["luft"], &groups["background"], &library, json)
            }
            _ => return,
        };
        out.send("settings.error", &result.is_none());
    }
}
