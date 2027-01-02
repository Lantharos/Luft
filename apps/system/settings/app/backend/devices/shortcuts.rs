use std::collections::BTreeMap;
use std::sync::OnceLock;

use adler::{App, Builder, Topic, Type, command, commands, topics};
use gio::prelude::*;
use serde::Serialize;
use serde_json::{Value, json};
use settings_lib::shortcuts::{self, Shortcut};

use super::super::changes::Changes;

const LUFT: &str = "com.lantharos.luft";
const REGISTRY: &str = "global-shortcuts";
const MEDIA: &str = "com.lantharos.luft.media-keys";
const PATHS: &str = "custom-keybindings";
const CUSTOM: &str = "com.lantharos.luft.custom-keybinding";
const FOLDER: &str = "/com/lantharos/luft/media-keys/custom-keybindings/";

/// The desktop’s own shortcuts.
static SHORTCUTS: Topic<[SystemShortcut]> = Topic::new("shortcuts");
/// Shortcuts that apps asked for.
static APP_SHORTCUTS: Topic<[AppShortcut]> = Topic::new("app-shortcuts");
/// Shortcuts the person made.
static CUSTOM_SHORTCUTS: Topic<[CustomShortcut]> = Topic::new("custom-shortcuts");
/// Whether a keyboard has a Copilot key.
static COPILOT_KEY: Topic<bool> = Topic::new("copilot-key");

#[derive(Serialize, Type)]
struct SystemShortcut {
    #[serde(flatten)]
    shortcut: &'static Shortcut,
    accelerators: Vec<String>,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct AppShortcut {
    app: String,
    app_name: String,
    key: String,
    name: String,
    accelerators: Vec<String>,
}

#[derive(Serialize, Type)]
struct CustomShortcut {
    path: String,
    name: String,
    command: String,
    accelerator: String,
}

fn catalog() -> &'static [Shortcut] {
    static CATALOG: OnceLock<Vec<Shortcut>> = OnceLock::new();
    CATALOG.get_or_init(shortcuts::all)
}

fn failed(error: gio::glib::BoolError) -> String {
    error.to_string()
}

pub async fn follow(app: &App) {
    app.send(&COPILOT_KEY, &shortcuts::copilot_key());
    tokio::join!(follow_system(app), follow_apps(app), follow_custom(app));
}

async fn follow_system(app: &App) {
    let changes = Changes::default();
    let mut schemas = BTreeMap::new();
    for shortcut in catalog() {
        schemas.entry(shortcut.schema.as_str()).or_insert_with(|| {
            let settings = gio::Settings::new(&shortcut.schema);
            changes.follow(&settings);
            settings
        });
    }
    loop {
        let shown: Vec<_> = catalog()
            .iter()
            .map(|shortcut| SystemShortcut {
                shortcut,
                accelerators: schemas[shortcut.schema.as_str()].get(&shortcut.key),
            })
            .collect();
        app.send(&SHORTCUTS, &shown);
        changes.next().await;
    }
}

/// What the apps asked for, by app and then by shortcut.
fn registry(luft: &gio::Settings) -> BTreeMap<String, BTreeMap<String, Value>> {
    serde_json::from_str(&luft.string(REGISTRY)).unwrap_or_default()
}

fn app_shortcuts(luft: &gio::Settings) -> Vec<AppShortcut> {
    let mut shown = Vec::new();
    for (app, shortcuts) in registry(luft) {
        let info = gio_unix::DesktopAppInfo::new(&format!("{app}.desktop"));
        let app_name = info.map_or_else(|| app.clone(), |info| info.name().into());
        shown.extend(shortcuts.into_iter().map(|(key, shortcut)| {
            AppShortcut {
                app: app.clone(),
                app_name: app_name.clone(),
                key,
                name: shortcut["description"]
                    .as_str()
                    .unwrap_or_default()
                    .to_owned(),
                accelerators: serde_json::from_value(shortcut["shortcuts"].clone())
                    .unwrap_or_default(),
            }
        }));
    }
    shown
}

async fn follow_apps(app: &App) {
    let luft = gio::Settings::new(LUFT);
    let changes = Changes::default();
    changes.follow_key(&luft, REGISTRY);
    loop {
        app.send(&APP_SHORTCUTS, &app_shortcuts(&luft));
        changes.next().await;
    }
}

fn paths(media: &gio::Settings) -> Vec<String> {
    media.get(PATHS)
}

async fn follow_custom(app: &App) {
    let media = gio::Settings::new(MEDIA);
    let changes = Changes::default();
    changes.follow_key(&media, PATHS);
    let mut entries = BTreeMap::new();
    loop {
        let paths = paths(&media);
        entries.retain(|path, _| paths.contains(path));
        for path in paths {
            if path.starts_with(FOLDER) && path.ends_with('/') && !path.contains("//") {
                entries.entry(path).or_insert_with_key(|path| {
                    let entry = gio::Settings::with_path(CUSTOM, path);
                    changes.follow(&entry);
                    entry
                });
            }
        }
        let shown: Vec<_> = entries
            .iter()
            .map(|(path, entry)| CustomShortcut {
                path: path.clone(),
                name: entry.string("name").into(),
                command: entry.string("command").into(),
                accelerator: entry.string("binding").into(),
            })
            .collect();
        app.send(&CUSTOM_SHORTCUTS, &shown);
        changes.next().await;
    }
}

/// Gives one of the desktop’s shortcuts other keys, or the ones it came with.
#[command]
fn set_shortcut(
    schema: String,
    key: String,
    accelerators: Option<Vec<String>>,
) -> Result<(), String> {
    if !catalog()
        .iter()
        .any(|shortcut| shortcut.schema == schema && shortcut.key == key)
    {
        return Err(format!("{schema} {key} isn’t a shortcut"));
    }
    let settings = gio::Settings::new(&schema);
    match accelerators {
        Some(accelerators) => settings.set(&key, accelerators).map_err(failed),
        None => {
            settings.reset(&key);
            Ok(())
        }
    }
}

#[command]
fn set_app_shortcut(app: String, key: String, accelerators: Vec<String>) -> Result<(), String> {
    let luft = gio::Settings::new(LUFT);
    let mut registry = registry(&luft);
    let shortcut = registry
        .get_mut(&app)
        .and_then(|shortcuts| shortcuts.get_mut(&key))
        .ok_or_else(|| format!("{app} has no shortcut {key}"))?;
    shortcut["shortcuts"] = json!(accelerators);
    shortcut["chosen"] = json!(true);
    luft.set_string(REGISTRY, &json!(registry).to_string())
        .map_err(failed)
}

/// Changes a shortcut the person made, or makes one when there’s no path.
#[command]
fn save_custom_shortcut(
    path: Option<String>,
    name: String,
    command: String,
    accelerator: String,
) -> Result<(), String> {
    let media = gio::Settings::new(MEDIA);
    let mut paths = paths(&media);
    let path = path.unwrap_or_else(|| {
        (0..)
            .map(|number| format!("{FOLDER}custom{number}/"))
            .find(|path| !paths.contains(path))
            .expect("there is always a next number")
    });
    let entry = gio::Settings::with_path(CUSTOM, &path);
    entry.delay();
    entry.set_string("name", name.trim()).map_err(failed)?;
    entry
        .set_string("command", command.trim())
        .map_err(failed)?;
    entry.set_string("binding", &accelerator).map_err(failed)?;
    entry.apply();
    if !paths.contains(&path) {
        paths.push(path);
        media.set(PATHS, paths).map_err(failed)?;
    }
    Ok(())
}

#[command]
fn remove_custom_shortcut(path: String) -> Result<(), String> {
    let media = gio::Settings::new(MEDIA);
    let mut paths = paths(&media);
    paths.retain(|other| *other != path);
    media.set(PATHS, paths).map_err(failed)?;
    let entry = gio::Settings::with_path(CUSTOM, &path);
    for key in ["name", "command", "binding"] {
        entry.reset(key);
    }
    Ok(())
}

pub fn shortcuts(app: Builder) -> Builder {
    app.commands(commands![
        set_shortcut,
        set_app_shortcut,
        save_custom_shortcut,
        remove_custom_shortcut,
    ])
    .topics(topics![
        SHORTCUTS,
        APP_SHORTCUTS,
        CUSTOM_SHORTCUTS,
        COPILOT_KEY
    ])
}
