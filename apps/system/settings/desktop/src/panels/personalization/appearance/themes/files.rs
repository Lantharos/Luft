use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

use gio::glib;
use gio::prelude::*;
use serde_json::Value;

use super::keys::{FILES, FileKey, Kind};
use super::settings::Values;

pub const FOLDER: &str = "files";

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

pub fn pack(values: &mut Values, theme: &Path, shared: &[PathBuf]) -> Result<(), String> {
    let mut copied: HashMap<PathBuf, String> = HashMap::new();
    for file in FILES {
        let Some(slot) = slot(values, file) else {
            continue;
        };
        let Some(source) = slot.as_str().and_then(|value| path_of(value, file.kind)) else {
            continue;
        };
        if !source.exists() || shared.iter().any(|folder| source.starts_with(folder)) {
            continue;
        }
        let relative = match copied.get(&source) {
            Some(relative) => relative.clone(),
            None => {
                let relative = copy_in(&source, theme)?;
                copied.insert(source, relative.clone());
                relative
            }
        };
        *slot = Value::String(relative);
    }
    Ok(())
}

pub fn unpack(values: &mut Values, theme: &Path) {
    for file in FILES {
        let Some(slot) = slot(values, file) else {
            continue;
        };
        if let Some(relative) = slot.as_str().filter(|value| is_relative(value)) {
            *slot = Value::String(stored(&theme.join(relative), file.kind));
        }
    }
}

fn is_relative(value: &str) -> bool {
    !value.is_empty()
        && !value.contains("://")
        && Path::new(value)
            .components()
            .all(|component| matches!(component, Component::Normal(_)))
}

fn copy_in(source: &Path, theme: &Path) -> Result<String, String> {
    let folder = theme.join(FOLDER);
    fs::create_dir_all(&folder).map_err(failed)?;
    let name = free_name(&folder, source);
    let target = folder.join(&name);
    if source.is_dir() {
        fs::create_dir(&target).map_err(failed)?;
        for entry in fs::read_dir(source).map_err(failed)?.flatten() {
            let path = entry.path();
            let hidden = entry.file_name().to_string_lossy().starts_with('.');
            if !hidden && path.is_file() {
                fs::copy(&path, target.join(entry.file_name())).map_err(failed)?;
            }
        }
    } else {
        fs::copy(source, &target).map_err(failed)?;
    }
    Ok(format!("{FOLDER}/{name}"))
}

fn free_name(folder: &Path, source: &Path) -> String {
    let name = source
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| FOLDER.to_owned());
    let (stem, extension) = match name.rsplit_once('.') {
        Some((stem, extension)) if !stem.is_empty() && source.is_file() => {
            (stem.to_owned(), format!(".{extension}"))
        }
        _ => (name.clone(), String::new()),
    };
    (1..)
        .map(|copy| match copy {
            1 => name.clone(),
            _ => format!("{stem} ({copy}){extension}"),
        })
        .find(|candidate| !folder.join(candidate).exists())
        .unwrap_or(name)
}

pub fn failed(error: impl std::fmt::Display) -> String {
    error.to_string()
}
