pub mod folder;
pub mod library;
pub mod thumbnails;

use std::path::{Path, PathBuf};

use adler::{App, command};
use luft_app::{file_manager, share};
use magpie_lib::{
    apps,
    folder::kinds,
    music::{self, Tags},
};

/// What the names of everything Magpie opens end in.
#[command]
pub fn openable() -> Vec<&'static str> {
    kinds::extensions()
}

/// The other apps that open this file.
#[command]
pub async fn other_apps(path: PathBuf) -> Vec<luft_app::apps::App> {
    adler::blocking(move || apps::others(&path)).await
}

#[command]
pub async fn open_with(app: App, path: PathBuf, with: String) -> Result<(), String> {
    apps::open_with(&path, &with, app.activation_token().await.as_deref())
}

#[command]
pub async fn show_in_folder(app: App, path: PathBuf) -> Result<(), String> {
    file_manager::show_in_folder(&path, app.activation_token().await.as_deref()).await
}

/// Opens the sheet where the person chooses a device or an app to send the file to.
#[command]
pub async fn send_file(path: PathBuf) -> Result<(), String> {
    share::send(&[Path::new(&path)]).await
}

/// The colours that stand out on a cover, from 0 to 1.
#[command]
pub async fn cover_colors(cover: PathBuf) -> Option<[[f32; 3]; 4]> {
    adler::blocking(move || music::palette(&cover)).await
}

/// What the songs among some files say about themselves, in the same order.
#[command]
pub async fn read_tags(paths: Vec<String>) -> Vec<Tags> {
    adler::blocking(move || music::read_all(&paths)).await
}
