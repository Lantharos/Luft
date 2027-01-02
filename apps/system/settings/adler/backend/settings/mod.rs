//! What Settings keeps in GSettings, group by group. The interface follows each group as a topic of
//! its own, so that a change only reaches the pages that show it.

use std::collections::BTreeMap;

use adler::{App, Builder, State, command, commands};
use gio::prelude::*;
use serde_json::Value;

use groups::GROUPS;

/// Keys of one schema, which the interface names `group.key`.
struct Group {
    id: &'static str,
    schema: &'static str,
    keys: &'static [&'static str],
    send: fn(&App, &gio::Settings),
}

/// Writes down groups: a name for Rust, one for the interface, the schema and its keys.
macro_rules! groups {
    ($($group:ident($id:literal, $schema:literal) { $($key:ident: $type:ty,)* })*) => {
        $(
            #[derive(serde::Serialize, adler::Type)]
            #[serde(rename_all = "kebab-case")]
            struct $group {
                $($key: $type,)*
            }

            impl $group {
                const TOPIC: adler::Topic<Self> =
                    adler::Topic::new(concat!($id, "-settings")).from_setup();

                fn send(app: &adler::App, settings: &gio::Settings) {
                    use gio::prelude::SettingsExtManual;
                    app.send(&Self::TOPIC, &Self {
                        $($key: settings.get(&stringify!($key).replace('_', "-")),)*
                    });
                }
            }
        )*

        pub const GROUPS: &[super::Group] = &[$(
            super::Group {
                id: $id,
                schema: $schema,
                keys: &[$(stringify!($key)),*],
                send: $group::send,
            }
        ),*];

        pub fn topics(app: adler::Builder) -> adler::Builder {
            app.topics(adler::topics![$($group::TOPIC),*])
        }
    };
}

mod groups;
mod stored;
pub mod words;

impl Group {
    fn has(&self, key: &str) -> bool {
        self.keys.contains(&key.replace('-', "_").as_str())
    }

    fn follow(&'static self, app: App) -> gio::Settings {
        let settings = gio::Settings::new(self.schema);
        (self.send)(&app, &settings);
        settings.connect_changed(None, move |settings, key| {
            if self.has(key) {
                (self.send)(&app, settings);
            }
        });
        settings
    }
}

/// Every group, by the name the interface has for it.
struct Groups(BTreeMap<&'static str, gio::Settings>);

/// What choosing a wallpaper changes together, which [`change`] leaves alone.
const WITH_THE_WALLPAPER: [&str; 6] = [
    "background.picture-uri",
    "background.picture-uri-dark",
    "luft.live-wallpaper",
    "luft.live-wallpaper-dark",
    "luft.wallpaper-focus",
    "luft.wallpaper-focus-dark",
];

/// Changes settings, named `group.key`. None change unless all of them can.
#[command]
fn change(groups: State<Groups>, values: BTreeMap<String, Value>) -> Result<(), String> {
    let mut writes = Vec::new();
    for (name, value) in &values {
        let known = name.split_once('.').and_then(|(id, key)| {
            let group = GROUPS
                .iter()
                .find(|group| group.id == id && group.has(key))?;
            Some((&groups.0[group.id], key))
        });
        let (settings, key) = known
            .filter(|_| !WITH_THE_WALLPAPER.contains(&name.as_str()))
            .ok_or_else(|| format!("{name} can’t be changed"))?;
        let spec = settings.settings_schema().expect("a schema").key(key);
        let value = settings_lib::gsettings::from_json(value, &spec.value_type())?;
        if !spec.range_check(&value) || !settings.is_writable(key) {
            return Err(format!("{name} can’t be {value}"));
        }
        writes.push((settings, key, value));
    }
    for (settings, key, value) in writes {
        settings
            .set_value(key, &value)
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn settings(app: Builder) -> Builder {
    app.plugin(groups::topics)
        .commands(commands![change])
        .setup(|app| {
            let groups = GROUPS
                .iter()
                .map(|group| (group.id, group.follow(app.clone())));
            app.manage(Groups(groups.collect()));
            Ok(())
        })
}
