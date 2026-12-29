use luft_app::portal::{self, FileChooser, Filter};
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use specta::Type;
use std::fs;

use super::cache::failed;
use super::library::{self, IMAGE_EXTENSIONS};
use crate::L10N;

#[derive(Deserialize, Type)]
#[serde(rename_all = "lowercase")]
enum WallpaperChoice {
    Picture,
    Folder,
    Wallpaper,
}

#[derive(Deserialize, Type)]
pub struct Choice {
    kind: WallpaperChoice,
}

impl Choice {
    pub const WALLPAPER: Self = Self {
        kind: WallpaperChoice::Wallpaper,
    };
}

#[derive(Serialize, Type)]
pub struct ChosenPicture {
    pub uri: String,
    shown: String,
}

fn first(uri: &str) -> Result<String, String> {
    let empty = || t!(L10N, "desktop-wallpaper-empty-folder");
    let path = portal::uri_path(uri).ok_or_else(empty)?;
    fs::read_dir(path)
        .map_err(failed)?
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
        .map(|entry| entry.path())
        .filter(|path| library::is_wallpaper(path) && !library::is_video(path))
        .map(|path| portal::path_uri(&path))
        .min()
        .ok_or_else(empty)
}

pub async fn select(Choice { kind }: Choice) -> Result<Option<ChosenPicture>, String> {
    if matches!(kind, WallpaperChoice::Folder) {
        let title = t!(L10N, "desktop-wallpaper-pick-folder");
        let picker = FileChooser {
            title: &title,
            ..FileChooser::default()
        };
        let Some(mut uri) = picker.open_folder().await? else {
            return Ok(None);
        };
        if !uri.ends_with('/') {
            uri.push('/');
        }
        return tokio::task::spawn_blocking(move || {
            let shown = first(&uri)?;
            Ok(Some(ChosenPicture { uri, shown }))
        })
        .await
        .map_err(failed)?;
    }
    let title = t!(L10N, "desktop-wallpaper-pick");
    let extensions: Vec<_> = match kind {
        WallpaperChoice::Wallpaper => library::extensions().collect(),
        _ => IMAGE_EXTENSIONS.into_iter().collect(),
    };
    let patterns = extensions
        .iter()
        .map(|extension| format!("*.{extension}"))
        .collect();
    Ok(portal::open_file(
        &title,
        Filter {
            name: &title,
            patterns,
        },
    )
    .await?
    .map(|uri| ChosenPicture {
        uri,
        shown: String::new(),
    }))
}
