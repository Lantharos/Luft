use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

use gio::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
pub(super) struct Wallpaper {
    path: PathBuf,
    name: String,
    group: String,
}

pub(super) fn library() -> Vec<Wallpaper> {
    let mut pictures = Vec::new();
    for data_dir in gio::glib::system_data_dirs() {
        let root = data_dir.join("backgrounds/luft");
        let Ok(folders) = fs::read_dir(root) else {
            continue;
        };
        for folder in folders.flatten() {
            let group = folder.file_name().to_string_lossy().into_owned();
            if !folder.path().is_dir()
                || pictures.iter().any(|item: &Wallpaper| item.group == group)
            {
                continue;
            }
            let Ok(entries) = fs::read_dir(folder.path()) else {
                continue;
            };
            for entry in entries.flatten() {
                let path = entry.path();
                if matches!(
                    path.extension().and_then(|s| s.to_str()),
                    Some("jpg" | "jpeg" | "png" | "webp")
                ) && path.is_file()
                {
                    let name = path
                        .file_stem()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .replace(['-', '_'], " ");
                    pictures.push(Wallpaper {
                        path,
                        name,
                        group: group.clone(),
                    });
                }
            }
        }
    }
    pictures.sort_by_cached_key(|w| (w.group != "Luft", w.group.clone(), w.name.clone()));
    pictures
}

#[derive(Deserialize)]
struct Metadata {
    focus: (f64, f64),
}

fn focus(luft: &gio::Settings, uri: &str, picture: &Wallpaper) -> (f64, f64) {
    let saved: HashMap<String, (f64, f64)> = luft.get("wallpaper-focus-chosen");
    saved
        .get(uri)
        .copied()
        .or_else(|| {
            let bytes = fs::read(picture.path.with_extension("json")).ok()?;
            Some(serde_json::from_slice::<Metadata>(&bytes).ok()?.focus)
        })
        .unwrap_or((0.5, 0.5))
}

pub(super) fn choose(
    luft: &gio::Settings,
    background: &gio::Settings,
    library: &[Wallpaper],
    json: &str,
) -> Option<()> {
    let path: PathBuf = serde_json::from_str(json).ok()?;
    let picture = library.iter().find(|w| w.path == path)?;
    let uri = gio::File::for_path(&path).uri();
    let focus = focus(luft, &uri, picture);
    let updates = [
        (background, "picture-uri", uri.to_variant()),
        (background, "picture-uri-dark", uri.to_variant()),
        (luft, "wallpaper-shuffle", "".to_variant()),
        (luft, "live-wallpaper", "".to_variant()),
        (luft, "live-wallpaper-dark", "".to_variant()),
        (luft, "wallpaper-focus", focus.to_variant()),
        (luft, "wallpaper-focus-dark", focus.to_variant()),
    ];
    if updates
        .iter()
        .any(|(settings, key, _)| !settings.is_writable(key))
    {
        return None;
    }
    for (settings, key, value) in updates {
        settings.set_value(key, &value).ok()?;
    }
    Some(())
}
