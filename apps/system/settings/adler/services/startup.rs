use crate::Sender;
use gio::{glib, prelude::*};
use gio_unix::DesktopAppInfo;
use luft_software::apps::startup;
use serde::{Deserialize, Serialize};
use std::{collections::BTreeSet, fs, path::PathBuf};

const GROUP: &str = "Desktop Entry";
const ENABLED: &str = "X-GNOME-Autostart-enabled";

#[derive(Serialize)]
struct Entry {
    id: String,
    name: String,
    enabled: bool,
    removable: bool,
}

fn user() -> PathBuf {
    glib::user_config_dir().join("autostart")
}
fn system(id: &str) -> Option<PathBuf> {
    glib::system_config_dirs()
        .into_iter()
        .map(|dir| dir.join("autostart").join(id))
        .find(|path| path.is_file())
}

fn entry(id: &str) -> Option<Entry> {
    let path = user().join(id);
    let base = system(id);
    if let Some(file) = &base {
        let info = DesktopAppInfo::from_filename(file)?;
        if info.is_hidden() || info.is_nodisplay() {
            return None;
        }
    }
    let chosen = if path.is_file() { path } else { base.clone()? };
    let info = DesktopAppInfo::from_filename(&chosen)?;
    if !info.shows_in(None)
        || info.boolean("X-GNOME-HiddenUnderSystemd")
        || info.has_key("X-GNOME-Autostart-Phase")
    {
        return None;
    }
    Some(Entry {
        id: id.to_owned(),
        name: info.display_name().to_string(),
        enabled: !info.is_hidden() && (!info.has_key(ENABLED) || info.boolean(ENABLED)),
        removable: base.is_none(),
    })
}

pub fn load(out: &Sender) {
    let mut ids = BTreeSet::new();
    for dir in glib::system_config_dirs()
        .into_iter()
        .map(|dir| dir.join("autostart"))
        .chain([user()])
    {
        for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
            if let Ok(id) = entry.file_name().into_string()
                && id.ends_with(".desktop")
            {
                ids.insert(id);
            }
        }
    }
    let mut entries: Vec<_> = ids.into_iter().filter_map(|id| entry(&id)).collect();
    entries.sort_by_cached_key(|item| item.name.to_lowercase());
    out.send("settings.startup", &entries);
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Action {
    Add,
    Remove,
    Enable,
    Disable,
}

#[derive(Deserialize)]
struct Request {
    id: String,
    action: Action,
}

pub fn change(out: &Sender, json: &str) -> Option<()> {
    let Request { id, action } = serde_json::from_str(json).ok()?;
    if super::system::preview() || !id.ends_with(".desktop") || id.contains(['/', '\0']) {
        return None;
    }
    let path = user().join(&id);
    match action {
        Action::Add => {
            if path.symlink_metadata().is_ok() || system(&id).is_some() {
                return None;
            }
            let launcher = DesktopAppInfo::new(&id)?;
            if !launcher.should_show() {
                return None;
            }
            startup::add(&id, &launcher.filename()?).ok()?;
        }
        Action::Remove => {
            if !entry(&id)?.removable {
                return None;
            }
            startup::forget(&id).ok()?;
        }
        Action::Enable | Action::Disable => {
            entry(&id)?;
            let enabled = matches!(action, Action::Enable);
            let source = if path.is_file() {
                path.clone()
            } else {
                system(&id)?
            };
            let file = glib::KeyFile::new();
            file.load_from_file(
                source,
                glib::KeyFileFlags::KEEP_COMMENTS | glib::KeyFileFlags::KEEP_TRANSLATIONS,
            )
            .ok()?;
            file.set_boolean(GROUP, "Hidden", !enabled);
            if enabled {
                file.set_boolean(GROUP, ENABLED, true);
            }
            fs::create_dir_all(user()).ok()?;
            file.save_to_file(path).ok()?;
        }
    }
    load(out);
    Some(())
}
