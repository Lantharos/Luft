use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};

use serde::Serialize;
use serde_json::Value;
use specta::Type;

use super::super::wallpaper::{library::is_wallpaper, thumbnail};
use super::files::path_of;
use super::keys::{
    ACCENT, BACKGROUND, COLOR_SCHEME, DARK, INTERFACE, KESTREL, Kind, LIVE, LIVE_DARK, LOOK,
    PICTURE, PICTURE_DARK, SHUFFLE, SHUFFLED, stills_of_live,
};
use super::palette;
use super::settings::{Source, Values};
use super::store::{Folders, Stored};

const WHITE: &str = "#ffffff";

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Theme {
    id: String,
    name: String,
    user: bool,
    settings: Values,
    wallpaper: Option<String>,
    wallpaper_accent: Option<String>,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Themes {
    themes: Vec<Theme>,
    applied: Option<String>,
    keys: BTreeMap<String, Vec<String>>,
    shuffled: BTreeMap<String, Vec<String>>,
}

impl Themes {
    pub(super) fn with_previews(mut self) -> Self {
        for theme in &mut self.themes {
            theme.wallpaper = theme.wallpaper.as_deref().and_then(|path| {
                thumbnail::preview(Path::new(path))
                    .ok()
                    .map(|thumbnail| thumbnail.to_string_lossy().into_owned())
            });
        }
        self
    }
}

pub fn list(source: &Source, folders: &Folders) -> Themes {
    let themes = folders
        .all()
        .into_iter()
        .filter_map(|stored| theme(source, stored))
        .collect();
    let keys = LOOK
        .iter()
        .map(|group| {
            let keys = group.keys.iter().map(|key| (*key).to_owned()).collect();
            (group.schema.to_owned(), keys)
        })
        .collect();
    let mut shuffled: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for (schema, key) in SHUFFLED {
        shuffled
            .entry((*schema).to_owned())
            .or_default()
            .push((*key).to_owned());
    }
    Themes {
        themes,
        applied: folders.applied(),
        keys,
        shuffled,
    }
}

fn theme(source: &Source, stored: Stored) -> Option<Theme> {
    let settings = source
        .resolve(LOOK, &stored.settings, &stills_of_live(&stored.settings))
        .ok()?;
    let wallpaper = preview(&settings);
    let wallpaper_accent = wallpaper
        .as_deref()
        .filter(|_| text(&settings, KESTREL, ACCENT) == "wallpaper")
        .and_then(accent_of);
    Some(Theme {
        id: stored.id,
        name: stored.name,
        user: stored.user,
        settings,
        wallpaper: wallpaper.map(|path| path.to_string_lossy().into_owned()),
        wallpaper_accent,
    })
}

fn accent_of(wallpaper: &Path) -> Option<String> {
    static ACCENTS: LazyLock<Mutex<HashMap<PathBuf, Option<String>>>> =
        LazyLock::new(Mutex::default);
    let mut accents = ACCENTS.lock().unwrap();
    accents
        .entry(wallpaper.to_owned())
        .or_insert_with(|| {
            palette::of(wallpaper)
                .ok()
                .map(|palette| palette.accent.unwrap_or_else(|| WHITE.to_owned()))
        })
        .clone()
}

fn text<'a>(settings: &'a Values, schema: &str, key: &str) -> &'a str {
    settings
        .get(schema)
        .and_then(|values| values.get(key))
        .and_then(Value::as_str)
        .unwrap_or_default()
}

fn preview(settings: &Values) -> Option<PathBuf> {
    let dark = text(settings, INTERFACE, COLOR_SCHEME) == DARK;
    let (live, picture) = if dark {
        (LIVE_DARK, PICTURE_DARK)
    } else {
        (LIVE, PICTURE)
    };
    let shown = path_of(text(settings, KESTREL, live), Kind::Uri)
        .or_else(|| path_of(text(settings, BACKGROUND, picture), Kind::Uri));
    match path_of(text(settings, KESTREL, SHUFFLE), Kind::Path) {
        Some(folder)
            if !shown
                .as_ref()
                .is_some_and(|shown| shown.starts_with(&folder)) =>
        {
            first_wallpaper(&folder)
        }
        _ => shown,
    }
}

fn first_wallpaper(folder: &Path) -> Option<PathBuf> {
    let mut wallpapers: Vec<PathBuf> = fs::read_dir(folder)
        .ok()?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| is_wallpaper(path))
        .collect();
    wallpapers.sort();
    wallpapers.into_iter().next()
}
