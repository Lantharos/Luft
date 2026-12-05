use std::fs;
use std::path::{Path, PathBuf};

use gio::prelude::*;
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::l10n::L10N;

#[derive(Serialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum WallpaperStyle {
    Light,
    Dark,
}

fn failed(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn is_same_picture(source: &Path, kept: &Path) -> bool {
    fs::read(source).is_ok_and(|picture| fs::read(kept).is_ok_and(|kept| kept == picture))
}

fn library_copy(source: &Path) -> Result<PathBuf, String> {
    let folder = luft_app::folders::wallpapers();
    if source.parent() == Some(folder.as_path()) {
        return Ok(source.to_path_buf());
    }
    fs::create_dir_all(&folder).map_err(failed)?;
    let name = source
        .file_name()
        .ok_or_else(|| t!(L10N, "magpie-file-no-name"))?;
    let size = fs::metadata(source).map_err(failed)?.len();
    let stem = source.file_stem().unwrap_or(name).to_string_lossy();
    let extension = source
        .extension()
        .map(|extension| format!(".{}", extension.to_string_lossy()))
        .unwrap_or_default();
    let mut target = folder.join(name);
    for copy in 2.. {
        match fs::metadata(&target) {
            Ok(existing) if existing.len() == size && is_same_picture(source, &target) => {
                return Ok(target);
            }
            Ok(_) => target = folder.join(format!("{stem} ({copy}){extension}")),
            Err(_) => break,
        }
    }
    fs::copy(source, &target).map_err(failed)?;
    Ok(target)
}

pub fn set_wallpaper(source: &Path) -> Result<WallpaperStyle, String> {
    let target = library_copy(source)?;
    let uri = gio::File::for_path(&target).uri();
    let dark =
        gio::Settings::new("org.gnome.desktop.interface").string("color-scheme") == "prefer-dark";
    let key = if dark {
        "picture-uri-dark"
    } else {
        "picture-uri"
    };
    gio::Settings::new("org.gnome.desktop.background")
        .set_string(key, &uri)
        .map_err(failed)?;
    gio::Settings::new("com.lantharos.kestrel")
        .set_string("wallpaper-shuffle", "")
        .map_err(failed)?;
    gio::Settings::sync();
    Ok(if dark {
        WallpaperStyle::Dark
    } else {
        WallpaperStyle::Light
    })
}
