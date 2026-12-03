//! The app menu of this account: the launchers and icons apps installed for it add.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const DEFAULT_DATA_DIRS: &str = "/usr/local/share:/usr/share";
const FLATPAK_EXPORTS: &str = "/var/lib/flatpak/exports/share";

pub fn applications() -> PathBuf {
    dirs::data_dir().unwrap_or_default().join("applications")
}

pub fn icons() -> PathBuf {
    dirs::data_dir().unwrap_or_default().join("icons/hicolor")
}

/// Whether an app from somewhere else, such as the system or Flatpak, has a launcher by this id.
pub fn taken_elsewhere(id: &str) -> bool {
    std::env::var("XDG_DATA_DIRS")
        .unwrap_or_else(|_| DEFAULT_DATA_DIRS.into())
        .split(':')
        .filter(|directory| !directory.is_empty())
        .map(PathBuf::from)
        .chain(dirs::data_dir().map(|data| data.join("flatpak/exports/share")))
        .chain([PathBuf::from(FLATPAK_EXPORTS)])
        .map(|directory| directory.join("applications"))
        .filter(|folder| *folder != applications())
        .any(|folder| folder.join(format!("{id}.desktop")).exists())
}

pub fn slug(name: &str) -> String {
    let slug: String = name
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() {
                character.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    let slug = slug
        .split('-')
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    if slug.is_empty() { "app".into() } else { slug }
}

/// Rebuilds the icon cache, without which new icons stay hidden.
pub fn refresh_icons() {
    let _ = Command::new("gtk-update-icon-cache")
        .args(["-q", "-t", "-f"])
        .arg(icons())
        .status();
}

pub fn refresh_menus(applications: &Path) {
    let _ = Command::new("update-desktop-database")
        .arg(applications)
        .status();
}

pub fn remove_icons(id: &str) {
    let Ok(sizes) = fs::read_dir(icons()) else {
        return;
    };
    for size in sizes.flatten() {
        for extension in ["svg", "png"] {
            let _ = fs::remove_file(size.path().join("apps").join(format!("{id}.{extension}")));
        }
    }
}
