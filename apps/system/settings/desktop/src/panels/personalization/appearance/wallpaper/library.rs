use std::fs;
use std::path::{Path, PathBuf};

use gio::glib;
use gio::prelude::*;
use luft_app::{folders, launch};
use luft_i18n::t;
use serde::Serialize;

use super::cache::failed;
use crate::L10N;

pub const IMAGE_EXTENSIONS: [&str; 6] = ["jpg", "jpeg", "png", "webp", "jxl", "avif"];
const VIDEO_EXTENSIONS: [&str; 4] = ["mp4", "webm", "mkv", "mov"];
const FIRST_SYSTEM_GROUP: &str = "Luft";

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Wallpaper {
    path: String,
    name: String,
    live: bool,
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperGroup {
    name: String,
    pub path: String,
    wallpapers: Vec<Wallpaper>,
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    system: Vec<WallpaperGroup>,
    pub folder: String,
    wallpapers: Vec<Wallpaper>,
    pub groups: Vec<WallpaperGroup>,
}

pub fn extensions() -> impl Iterator<Item = &'static str> {
    IMAGE_EXTENSIONS.into_iter().chain(VIDEO_EXTENSIONS)
}

pub fn extension(path: &Path) -> String {
    path.extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
}

pub fn is_video(path: &Path) -> bool {
    VIDEO_EXTENSIONS.contains(&extension(path).as_str())
}

fn is_hidden(path: &Path) -> bool {
    path.file_name()
        .is_none_or(|name| name.to_string_lossy().starts_with('.'))
}

pub fn is_wallpaper(path: &Path) -> bool {
    !is_hidden(path)
        && path.is_file()
        && (is_video(path) || IMAGE_EXTENSIONS.contains(&extension(path).as_str()))
}

fn is_group(path: &Path) -> bool {
    !is_hidden(path) && path.is_dir()
}

fn entries(folder: &Path) -> impl Iterator<Item = PathBuf> {
    fs::read_dir(folder)
        .into_iter()
        .flat_map(|entries| entries.flatten().map(|entry| entry.path()))
}

fn display_name(path: &Path) -> String {
    path.file_stem()
        .map(|stem| stem.to_string_lossy().replace(['-', '_'], " "))
        .unwrap_or_default()
}

fn system_folders() -> Vec<PathBuf> {
    let mut folders: Vec<PathBuf> = Vec::new();
    for folder in glib::system_data_dirs()
        .into_iter()
        .map(|data| data.join("backgrounds/luft"))
    {
        if !folders.contains(&folder) {
            folders.push(folder);
        }
    }
    folders
}

fn wallpaper(path: &Path) -> Wallpaper {
    Wallpaper {
        name: display_name(path),
        live: is_video(path),
        path: path.to_string_lossy().into_owned(),
    }
}

fn sorted(mut wallpapers: Vec<Wallpaper>) -> Vec<Wallpaper> {
    wallpapers.sort_by_cached_key(|wallpaper| wallpaper.name.to_lowercase());
    wallpapers
}

fn wallpapers_in(folder: &Path) -> impl Iterator<Item = Wallpaper> {
    entries(folder)
        .filter(|path| is_wallpaper(path))
        .map(|path| wallpaper(&path))
}

fn group(folder: &Path) -> Option<WallpaperGroup> {
    let name = folder.file_name()?.to_string_lossy().into_owned();
    let wallpapers = sorted(wallpapers_in(folder).collect());
    (!wallpapers.is_empty()).then_some(WallpaperGroup {
        name,
        path: folder.to_string_lossy().into_owned(),
        wallpapers,
    })
}

fn groups_in(folder: &Path) -> impl Iterator<Item = WallpaperGroup> {
    entries(folder)
        .filter(|path| is_group(path))
        .filter_map(|path| group(&path))
}

fn system_groups() -> Vec<WallpaperGroup> {
    let mut groups: Vec<WallpaperGroup> = Vec::new();
    for found in system_folders().iter().flat_map(|folder| groups_in(folder)) {
        if !groups.iter().any(|group| group.name == found.name) {
            groups.push(found);
        }
    }
    groups
        .sort_by_cached_key(|group| (group.name != FIRST_SYSTEM_GROUP, group.name.to_lowercase()));
    groups
}

pub fn list() -> Result<Library, String> {
    let own = folders::wallpapers();
    let mut groups: Vec<WallpaperGroup> = groups_in(&own).collect();
    groups.sort_by_cached_key(|group| group.name.to_lowercase());
    Ok(Library {
        system: system_groups(),
        folder: own.to_string_lossy().into_owned(),
        wallpapers: sorted(wallpapers_in(&own).collect()),
        groups,
    })
}

fn free_path(folder: &Path, source: &Path) -> PathBuf {
    let stem = source.file_stem().unwrap_or_default().to_string_lossy();
    let extension = extension(source);
    let mut target = folder.join(format!("{stem}.{extension}"));
    for copy in 2.. {
        if !target.exists() {
            break;
        }
        target = folder.join(format!("{stem} ({copy}).{extension}"));
    }
    target
}

pub fn add(files: &[PathBuf]) -> Result<(), String> {
    let folder = folders::wallpapers();
    fs::create_dir_all(&folder).map_err(failed)?;
    for file in files {
        if file.parent() != Some(folder.as_path()) {
            fs::copy(file, free_path(&folder, file)).map_err(failed)?;
        }
    }
    Ok(())
}

/// The first picture in a folder.
pub fn first_picture(folder: &Path) -> Result<PathBuf, String> {
    fs::read_dir(folder)
        .map_err(failed)?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| is_wallpaper(path) && !is_video(path))
        .min()
        .ok_or_else(|| t!(L10N, "desktop-wallpaper-empty-folder"))
}

pub fn open_folder(token: Option<&str>) -> Result<(), String> {
    let folder = folders::wallpapers();
    fs::create_dir_all(&folder).map_err(failed)?;
    launch::open(&gio::File::for_path(&folder).uri(), token).map_err(failed)
}
