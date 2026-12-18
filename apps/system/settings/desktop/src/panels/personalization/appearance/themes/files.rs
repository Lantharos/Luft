use std::fs;
use std::path::{Component, Path, PathBuf};

use gio::glib;
use gio::prelude::*;
use serde_json::Value;

use super::super::wallpaper::library::is_wallpaper;
use super::keys::{FILES, FileKey, Kind};
use super::settings::Values;

pub const FOLDER: &str = "files";

pub type Packed = Vec<(PathBuf, String)>;

pub fn shared_folders() -> Vec<PathBuf> {
    glib::system_data_dirs()
        .into_iter()
        .map(|data| data.join("backgrounds"))
        .collect()
}

pub fn path_of(value: &str, kind: Kind) -> Option<PathBuf> {
    match kind {
        _ if value.is_empty() => None,
        Kind::Uri => gio::File::for_uri(value).path(),
        Kind::Path => Some(PathBuf::from(value)),
    }
}

pub fn stored(path: &Path, kind: Kind) -> String {
    match kind {
        Kind::Uri => gio::File::for_path(path).uri().into(),
        Kind::Path => path.to_string_lossy().into_owned(),
    }
}

fn slot<'a>(values: &'a mut Values, file: &FileKey) -> Option<&'a mut Value> {
    values.get_mut(file.schema)?.get_mut(file.key)
}

pub fn pack(values: &mut Values, shared: &[PathBuf]) -> Packed {
    let mut packed = Packed::new();
    for file in FILES {
        let Some(slot) = slot(values, file) else {
            continue;
        };
        let Some(source) = slot.as_str().and_then(|value| path_of(value, file.kind)) else {
            continue;
        };
        if shared.iter().any(|folder| source.starts_with(folder)) {
            continue;
        }
        if !valid_media(&source, file.kind) {
            *slot = Value::String(String::new());
            continue;
        }
        let inside = if file.kind == Kind::Path {
            let before = packed.len();
            for path in visible_files(&source) {
                take(&mut packed, path);
            }
            if packed.len() == before {
                continue;
            }
            FOLDER.to_owned()
        } else {
            format!("{FOLDER}/{}", take(&mut packed, source))
        };
        *slot = Value::String(inside);
    }
    packed
}

pub fn unpack(values: &mut Values, wallpapers: &Path) {
    for file in FILES {
        let Some(slot) = slot(values, file) else {
            continue;
        };
        if let Some(inside) = slot.as_str().and_then(packed_path) {
            let path = if inside.as_os_str().is_empty() {
                wallpapers.to_owned()
            } else {
                wallpapers.join(inside)
            };
            *slot = Value::String(stored(&path, file.kind));
        }
    }
}

pub fn free_folder(parent: &Path, name: &str) -> PathBuf {
    let name = name.replace('/', "-");
    let name = match name.trim().trim_start_matches('.') {
        "" => FOLDER,
        name => name,
    };
    (1..)
        .map(|copy| match copy {
            1 => parent.join(name),
            _ => parent.join(format!("{name} ({copy})")),
        })
        .find(|candidate| !candidate.exists())
        .unwrap_or_else(|| parent.join(name))
}

fn packed_path(value: &str) -> Option<PathBuf> {
    let path = Path::new(value);
    let inside = path.strip_prefix(FOLDER).ok()?;
    path.components()
        .all(|component| matches!(component, Component::Normal(_)))
        .then(|| inside.to_owned())
}

fn visible_files(folder: &Path) -> impl Iterator<Item = PathBuf> {
    fs::read_dir(folder)
        .into_iter()
        .flat_map(|entries| entries.flatten())
        .filter(|entry| !entry.file_name().to_string_lossy().starts_with('.'))
        .map(|entry| entry.path())
        .filter(|path| valid_media(path, Kind::Uri))
}

fn take(packed: &mut Packed, source: PathBuf) -> String {
    if let Some((_, name)) = packed.iter().find(|(known, _)| *known == source) {
        return name.clone();
    }
    let name = free_name(packed, &source);
    packed.push((source, name.clone()));
    name
}

fn free_name(packed: &Packed, source: &Path) -> String {
    let name = source
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| FOLDER.to_owned());
    let (stem, extension) = match name.rsplit_once('.') {
        Some((stem, extension)) if !stem.is_empty() => (stem.to_owned(), format!(".{extension}")),
        _ => (name.clone(), String::new()),
    };
    (1..)
        .map(|copy| match copy {
            1 => name.clone(),
            _ => format!("{stem} ({copy}){extension}"),
        })
        .find(|candidate| !packed.iter().any(|(_, taken)| taken == candidate))
        .unwrap_or(name)
}

pub fn failed(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn valid_media(path: &Path, kind: Kind) -> bool {
    path.symlink_metadata().is_ok_and(|meta| match kind {
        Kind::Path => meta.is_dir(),
        Kind::Uri => meta.is_file() && is_wallpaper(path),
    })
}

pub fn valid_sources(values: &Values, staging: &Path) -> bool {
    let shared = shared_folders();
    FILES.iter().all(|file| {
        let Some(value) = values
            .get(file.schema)
            .and_then(|group| group.get(file.key))
            .and_then(Value::as_str)
            .filter(|value| !value.is_empty())
        else {
            return true;
        };
        if let Some(inside) = packed_path(value) {
            return valid_media(&staging.join(FOLDER).join(inside), file.kind);
        }
        let Some(source) = path_of(value, file.kind) else {
            return false;
        };
        source.is_absolute()
            && source.canonicalize().is_ok_and(|path| {
                shared.iter().any(|dir| path.starts_with(dir)) && valid_media(&path, file.kind)
            })
    })
}

pub fn valid_contents(folder: &Path) -> bool {
    let Ok(items) = fs::read_dir(folder) else {
        return false;
    };
    for item in items {
        let Ok(entry) = item else {
            return false;
        };
        if entry.file_name() == super::store::THEME_FILE {
            continue;
        }
        let path = entry.path();
        if entry.file_name() != FOLDER || !valid_media(&path, Kind::Path) {
            return false;
        }
        let Ok(mut contents) = fs::read_dir(path) else {
            return false;
        };
        if !contents.all(|entry| entry.is_ok_and(|file| valid_media(&file.path(), Kind::Uri))) {
            return false;
        }
    }
    true
}
