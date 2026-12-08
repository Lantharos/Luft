use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use specta::Type;

use super::super::wallpaper::{focus, library::is_video};
use super::files::{failed, stored};
use super::keys::{
    ACCENT, ACCENT_COLOR, BACKGROUND, COLOR_SCHEME, DARK, DARK_SCHEDULE, FOCUS, FOCUS_DARK,
    INTERFACE, KESTREL, Kind, LIGHT, LIVE, LIVE_DARK, LOOK, PICTURE, PICTURE_DARK, SHUFFLE,
    stills_of_live,
};
use super::palette;
use super::settings::{Source, Values};
use super::store::{self, Folders, ThemeFile};

#[derive(Serialize, Deserialize, Type)]
pub struct Snapshot {
    settings: Values,
    applied: Option<String>,
}

pub fn save(source: &Source, folders: &Folders, name: &str) -> Result<String, String> {
    let id = folders.free_id(name);
    keep(folders, &id, name, source.capture(LOOK))?;
    folders.set_applied(Some(&id))?;
    Ok(id)
}

pub fn update(source: &Source, folders: &Folders, id: &str) -> Result<(), String> {
    let theme = folders.user_theme(id)?;
    keep(folders, id, &theme.name, source.capture(LOOK))?;
    folders.set_applied(Some(id))
}

pub fn keep(folders: &Folders, id: &str, name: &str, mut settings: Values) -> Result<(), String> {
    for (schema, key) in stills_of_live(&settings) {
        if let Some(values) = settings.get_mut(schema) {
            values.remove(key);
        }
    }
    let staging = folders.staging()?;
    let theme = ThemeFile {
        name: name.to_owned(),
        settings,
    };
    store::write(staging.path(), &theme)?;
    folders.settle(staging, id)
}

pub fn rename(folders: &Folders, id: &str, name: &str) -> Result<(), String> {
    let theme = folders.user_theme(id)?;
    let mut file = store::read(&theme.folder)?;
    file.name = name.to_owned();
    store::write(&theme.folder, &file)
}

pub fn duplicate(folders: &Folders, id: &str, name: &str) -> Result<String, String> {
    let theme = folders.find(id)?;
    let copy = folders.free_id(name);
    keep(folders, &copy, name, theme.settings)?;
    Ok(copy)
}

pub fn delete(folders: &Folders, id: &str) -> Result<(), String> {
    let theme = folders.user_theme(id)?;
    fs::remove_dir_all(&theme.folder).map_err(failed)?;
    if folders.applied().is_none() {
        folders.set_applied(None)?;
    }
    Ok(())
}

pub fn apply(source: &Source, folders: &Folders, id: &str) -> Result<Snapshot, String> {
    let theme = folders.find(id)?;
    let before = Snapshot {
        settings: source.capture(LOOK),
        applied: folders.applied(),
    };
    source.apply(LOOK, &theme.settings, &stills_of_live(&theme.settings))?;
    folders.set_applied(Some(id))?;
    Ok(before)
}

pub fn restore(source: &Source, folders: &Folders, snapshot: &Snapshot) -> Result<(), String> {
    source.apply(
        LOOK,
        &snapshot.settings,
        &stills_of_live(&snapshot.settings),
    )?;
    folders.set_applied(snapshot.applied.as_deref())
}

pub fn from_wallpaper(
    source: &Source,
    folders: &Folders,
    wallpaper: &Path,
    name: &str,
) -> Result<String, String> {
    let palette = palette::of(wallpaper)?;
    let focus = focus::of(wallpaper);
    let uri = stored(wallpaper, Kind::Uri);
    let live = if is_video(wallpaper) {
        uri.as_str()
    } else {
        ""
    };
    let mut settings = source.capture(LOOK);
    let mut set = |schema: &str, key: &str, value: Value| {
        settings
            .entry(schema.to_owned())
            .or_default()
            .insert(key.to_owned(), value);
    };
    set(BACKGROUND, PICTURE, json!(uri));
    set(BACKGROUND, PICTURE_DARK, json!(uri));
    set(KESTREL, LIVE, json!(live));
    set(KESTREL, LIVE_DARK, json!(live));
    set(KESTREL, SHUFFLE, json!(""));
    set(KESTREL, FOCUS, json!([focus.x, focus.y]));
    set(KESTREL, FOCUS_DARK, json!([focus.x, focus.y]));
    set(
        INTERFACE,
        COLOR_SCHEME,
        json!(if palette.bright { LIGHT } else { DARK }),
    );
    set(KESTREL, DARK_SCHEDULE, json!("off"));
    match palette.accent {
        Some(color) => {
            set(KESTREL, ACCENT, json!("custom"));
            set(KESTREL, ACCENT_COLOR, json!(color));
        }
        None => set(KESTREL, ACCENT, json!("white")),
    }
    let id = folders.free_id(name);
    keep(folders, &id, name, settings)?;
    Ok(id)
}
