use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::PathBuf;

use adler::{App, Builder, Topic, Type, command, commands, topics};
use gio::{glib, prelude::*};
use gio_unix::DesktopAppInfo;
use luft_dbus::failed;
use luft_software::apps::startup as entries;
use serde::Serialize;

use super::super::super::outside;

const GROUP: &str = "Desktop Entry";
const ENABLED: &str = "X-GNOME-Autostart-enabled";

/// What starts when the person signs in.
static STARTUP: Topic<[StartupApp]> = Topic::new("startup-apps");

#[derive(Serialize, Type)]
struct StartupApp {
    id: String,
    name: String,
    enabled: bool,
    removable: bool,
}

fn user() -> PathBuf {
    glib::user_config_dir().join("autostart")
}

fn system() -> impl Iterator<Item = PathBuf> {
    glib::system_config_dirs()
        .into_iter()
        .map(|folder| folder.join("autostart"))
}

fn of_system(id: &str) -> Option<PathBuf> {
    system()
        .map(|folder| folder.join(id))
        .find(|path| path.is_file())
}

/// The file that decides about an entry: the person’s own, or else the system’s.
fn deciding(id: &str) -> Option<PathBuf> {
    Some(user().join(id))
        .filter(|path| path.is_file())
        .or_else(|| of_system(id))
}

fn entry(id: &str) -> Option<StartupApp> {
    let base = of_system(id);
    if let Some(file) = &base {
        let info = DesktopAppInfo::from_filename(file)?;
        if info.is_hidden() || info.is_nodisplay() {
            return None;
        }
    }
    let info = DesktopAppInfo::from_filename(deciding(id)?)?;
    if !info.shows_in(None)
        || info.boolean("X-GNOME-HiddenUnderSystemd")
        || info.has_key("X-GNOME-Autostart-Phase")
    {
        return None;
    }
    Some(StartupApp {
        id: id.to_owned(),
        name: info.display_name().to_string(),
        enabled: !info.is_hidden() && (!info.has_key(ENABLED) || info.boolean(ENABLED)),
        removable: base.is_none(),
    })
}

pub fn load(app: &App) {
    let ids: BTreeSet<String> = system()
        .chain([user()])
        .filter_map(|folder| fs::read_dir(folder).ok())
        .flatten()
        .flatten()
        .filter_map(|file| file.file_name().into_string().ok())
        .filter(|id| id.ends_with(".desktop"))
        .collect();
    let mut entries: Vec<_> = ids.iter().filter_map(|id| entry(id)).collect();
    entries.sort_by_cached_key(|entry| entry.name.to_lowercase());
    app.send(&STARTUP, &entries);
}

/// Starts an installed app when the person signs in.
#[command]
fn add_startup_app(app: App, id: String) -> io::Result<()> {
    if let Some(launcher) = DesktopAppInfo::new(&id).and_then(|info| info.filename()) {
        entries::add(&id, &launcher)?;
    }
    load(&app);
    Ok(())
}

#[command]
fn remove_startup_app(app: App, id: String) -> io::Result<()> {
    entries::forget(&id)?;
    load(&app);
    Ok(())
}

fn enable(id: &str, enabled: bool) -> Result<(), String> {
    let Some(source) = deciding(id) else {
        return Ok(());
    };
    let file = glib::KeyFile::new();
    let flags = glib::KeyFileFlags::KEEP_COMMENTS | glib::KeyFileFlags::KEEP_TRANSLATIONS;
    file.load_from_file(source, flags).map_err(failed)?;
    file.set_boolean(GROUP, "Hidden", !enabled);
    if enabled {
        file.set_boolean(GROUP, ENABLED, true);
    }
    fs::create_dir_all(user()).map_err(failed)?;
    file.save_to_file(user().join(id)).map_err(failed)
}

/// Keeps an app among those that start, without starting it.
#[command]
fn enable_startup_app(app: App, id: String, enabled: bool) -> Result<(), String> {
    enable(&id, enabled)?;
    load(&app);
    Ok(())
}

pub fn startup(app: Builder) -> Builder {
    app.commands(outside(commands![
        add_startup_app,
        remove_startup_app,
        enable_startup_app,
    ]))
    .topics(topics![STARTUP])
}
