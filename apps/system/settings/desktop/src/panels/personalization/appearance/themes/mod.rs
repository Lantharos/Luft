mod archive;
mod files;
mod keys;
mod library;
mod ops;
mod palette;
mod settings;
mod store;

use std::path::PathBuf;

use luft_i18n::t;

pub use archive::EXTENSION;
use files::{failed, shared_folders};
pub use library::Themes;
pub use ops::Snapshot;
use settings::Source;
use store::Folders;

use crate::L10N;

async fn blocking<T, F>(work: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(&Source, &Folders) -> Result<T, String> + Send + 'static,
{
    tokio::task::spawn_blocking(move || work(&Source::system()?, &Folders::system()))
        .await
        .map_err(failed)?
}

pub async fn list() -> Result<Themes, String> {
    blocking(|source, folders| Ok(library::list(source, folders).with_previews())).await
}

/// Makes the desktop look like a theme, and gives what it looked like before.
pub async fn apply(id: String) -> Result<Snapshot, String> {
    blocking(move |source, folders| ops::apply(source, folders, &id)).await
}

pub async fn restore(snapshot: Snapshot) -> Result<(), String> {
    blocking(move |source, folders| ops::restore(source, folders, &snapshot)).await
}

pub async fn save(name: String) -> Result<(), String> {
    blocking(move |source, folders| ops::save(source, folders, &name)).await
}

pub async fn update(id: String) -> Result<(), String> {
    blocking(move |source, folders| ops::update(source, folders, &id)).await
}

pub async fn rename(id: String, name: String) -> Result<(), String> {
    blocking(move |_, folders| ops::rename(folders, &id, &name)).await
}

pub async fn duplicate(id: String) -> Result<(), String> {
    blocking(move |_, folders| {
        let name = t!(L10N, "desktop-themes-copy", name = folders.find(&id)?.name);
        ops::duplicate(folders, &id, &name)
    })
    .await
}

pub async fn delete(id: String) -> Result<(), String> {
    blocking(move |_, folders| ops::delete(folders, &id)).await
}

pub async fn from_wallpaper(wallpaper: PathBuf, name: String) -> Result<(), String> {
    blocking(move |source, folders| ops::from_wallpaper(source, folders, &wallpaper, &name)).await
}

/// Saves a theme as a file.
pub async fn export(id: String, target: PathBuf) -> Result<(), String> {
    blocking(move |_, folders| {
        let theme = folders.find(&id)?;
        archive::export(&theme.name, &theme.settings, &target, &shared_folders())
    })
    .await
}

/// Adds the theme in a file, and gives its name.
pub async fn import(file: PathBuf) -> Result<String, String> {
    blocking(move |source, folders| {
        let id = archive::install(source, folders, &file)?;
        folders.find(&id).map(|theme| theme.name)
    })
    .await
}
