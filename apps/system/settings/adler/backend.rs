use std::collections::BTreeMap;

use gio::prelude::*;
use serde_json::{Map, Value};

use crate::Sender;

#[path = "audio/mod.rs"]
mod audio;
#[path = "visual/lock.rs"]
mod lock;
#[path = "updates/mod.rs"]
mod updates;
#[path = "../desktop/src/gsettings/value.rs"]
mod value;
#[path = "wallpaper.rs"]
mod wallpaper;

#[path = "services/bus.rs"]
mod bus;
#[path = "connections/mod.rs"]
mod connections;
#[path = "system/mod.rs"]
mod maintenance;
#[path = "services/preferences.rs"]
mod preferences;
#[path = "services/scopes.rs"]
mod scopes;
#[path = "keyboard/shortcuts.rs"]
mod shortcuts;
#[path = "services/startup.rs"]
mod startup;
#[path = "services/system.rs"]
mod system;
pub use system::{activate, arguments};
#[path = "devices/tablets.rs"]
mod tablets;
use scopes::{SCOPES, Scope};

impl Scope {
    fn observe(&'static self, out: Sender) -> gio::Settings {
        let settings = gio::Settings::new(self.schema);
        let publish = move |settings: &gio::Settings| {
            let values: Map<_, _> = self
                .keys
                .iter()
                .map(|&key| {
                    let value = match key {
                        "picture-uri"
                        | "picture-uri-dark"
                        | "live-wallpaper"
                        | "live-wallpaper-dark" => {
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
        if (id == "background" && key != "picture-options")
            || (id == "luft"
                && matches!(
                    key,
                    "live-wallpaper"
                        | "live-wallpaper-dark"
                        | "wallpaper-focus"
                        | "wallpaper-focus-dark"
                ))
        {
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

pub fn start(out: Sender, args: Vec<String>) -> impl FnMut(&str, &str) + 'static {
    let source = gio::SettingsSchemaSource::default().expect("desktop settings schemas");
    let ready = SCOPES.iter().all(|s| {
        source
            .lookup(s.schema, true)
            .is_some_and(|schema| s.keys.iter().all(|key| schema.has_key(key)))
    });
    let mut groups = Groups::new();
    let mut gallery = None;
    let mut glass = lock::Glass::default();
    let mut samples = lock::Samples::default();
    let mut displays = bus::Displays::new(out.clone());
    let mut devices = connections::Devices::new(out.clone());
    let mut sound = None;
    let updates = updates::Updates::default();
    let mut maintenance = maintenance::Maintenance::default();
    let mut shortcuts = None;
    let mut tablets = None;
    if ready {
        for scope in SCOPES {
            groups.insert(scope.id, scope.observe(out.clone()));
        }
        system::identify(&out, args);
    }
    out.send("settings.ready", &ready);
    move |topic, json| {
        if !ready {
            return;
        }
        let result = match topic {
            "settings.spectrum" => {
                let image = (json == "true").then(|| {
                    let pixels = include_bytes!(concat!(env!("OUT_DIR"), "/spectrum.rgba"));
                    adler::Image::from_premultiplied(360, 180, pixels.to_vec())
                });
                return out.frame("settings.spectrum", image);
            }
            "settings.lock.samples" => return samples.change(&out, json),
            "settings.lock" => return glass.change(&out, json),
            "settings.change" => update(&groups, json),
            "settings.wallpaper" => wallpaper::choose(&groups["luft"], &groups["background"], json),
            "settings.watch" => {
                devices.watch(json);
                let page = serde_json::from_str::<String>(json);
                displays.watch(matches!(
                    page.as_deref(),
                    Ok("display" | "home" | "pen" | "wallpaper")
                ));
                drop(gallery.take());
                gallery = matches!(page.as_deref(), Ok("wallpaper"))
                    .then(|| wallpaper::Gallery::watch(out.clone()));
                maintenance.watch(&out, page.as_deref().unwrap_or_default());
                tablets = matches!(page.as_deref(), Ok("pen"))
                    .then(|| tablets::Tablets::watch(out.clone()));
                drop(shortcuts.take());
                match page.as_deref() {
                    Ok("updates") => updates.load(&out),
                    Ok(page @ ("home" | "system")) => updates.overview(&out, page == "system"),
                    Ok("startup") => startup::load(&out),
                    Ok("keyboard" | "input") => {
                        shortcuts = Some(shortcuts::Shortcuts::watch(out.clone()));
                    }
                    Ok("defaults") => preferences::defaults(&out),
                    Ok("apps") => {
                        preferences::defaults(&out);
                        startup::load(&out);
                    }
                    _ => (),
                }
                sound = if matches!(page.as_deref(), Ok("sounds" | "home")) {
                    let stream = audio::Sound::start(out.clone());
                    if stream.is_none() {
                        out.send("settings.audio", &Value::Null);
                    }
                    stream
                } else {
                    None
                };
                return;
            }
            "settings.audio" => sound.as_mut().and_then(|stream| stream.send(json)),
            "settings.tablet" => tablets.as_ref().and_then(|state| state.apply(json)),
            "settings.language" => return preferences::account(out.clone(), "SetLanguage", json),
            "settings.name" => return preferences::account(out.clone(), "SetRealName", json),
            "settings.default" => preferences::set_default(&out, json),
            "settings.startup" => startup::change(&out, json),
            "settings.enrollment" => return maintenance.sticks(&out, json),
            "settings.maintenance" => return maintenance::request(&out, json),
            "settings.maintenanceForget" => {
                return out.send("settings.maintenanceResult", &Value::Null);
            }
            "settings.updates" => return updates.request(&out, json),
            "settings.shortcut" => return shortcuts::request(shortcuts.as_ref(), &out, json),
            "settings.device" => return devices.request(json),
            "settings.displays.apply" => return displays.apply(json),
            _ => return,
        };
        out.send("settings.error", &result.is_none());
    }
}
