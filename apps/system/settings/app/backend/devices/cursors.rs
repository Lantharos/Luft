use std::path::PathBuf;

use adler::{App, Builder, Channel, Topic, blocking, command, commands, topics};
use gio::prelude::*;
use settings_lib::cursors::{self, CursorTheme, InstallState, Order, StorePage};
use tokio::sync::Semaphore;

use super::super::folders::Followed;
use super::super::outside;

/// The pointers there are.
static CURSOR_THEMES: Topic<[CursorTheme]> = Topic::new("cursor-themes");
/// As many pictures as are downloaded at once.
static DOWNLOADING: Semaphore = Semaphore::const_new(4);

async fn load(app: &App) {
    app.send(&CURSOR_THEMES, &blocking(cursors::list).await);
}

pub async fn follow(app: &App) {
    let folders = Followed::new(cursors::search_path(), 1);
    loop {
        load(app).await;
        folders.changed().await;
    }
}

/// A picture of a few shapes of a theme.
#[command]
async fn cursor_preview(theme: PathBuf) -> Result<String, String> {
    blocking(move || cursors::preview(&theme)).await
}

#[command]
async fn remove_cursors(app: App, name: String) -> Result<(), String> {
    blocking(move || {
        cursors::remove(&name)?;
        let settings = gio::Settings::new("org.gnome.desktop.interface");
        if settings.string("cursor-theme") == name {
            settings.reset("cursor-theme");
            gio::Settings::sync();
        }
        Ok::<_, String>(())
    })
    .await?;
    load(&app).await;
    Ok(())
}

#[command]
async fn open_cursors_folder(app: App) -> Result<(), String> {
    cursors::open_folder(app.activation_token().await.as_deref())
}

/// A page of pointers from the store, counted from 0.
#[command]
async fn browse_cursors(search: String, order: Order, page: u32) -> Result<StorePage, String> {
    blocking(move || cursors::browse(&search, order, page)).await
}

/// The picture of a pointer in the store.
#[command]
async fn cursor_thumbnail(url: String) -> Result<PathBuf, String> {
    let _downloading = DOWNLOADING.acquire().await;
    blocking(move || cursors::thumbnail(&url)).await
}

/// Downloads a pointer from the store, and gives the names of what was in it.
#[command]
async fn install_cursors(
    app: App,
    id: u64,
    file: u32,
    progress: Channel<InstallState>,
) -> Result<Vec<String>, String> {
    let installed =
        blocking(move || cursors::install(id, file, &|state| progress.send(state))).await?;
    load(&app).await;
    Ok(installed)
}

#[command]
async fn open_store_page(app: App, id: u64) -> Result<(), String> {
    cursors::open_page(id, app.activation_token().await.as_deref())
}

pub fn cursors(app: Builder) -> Builder {
    app.commands(outside(commands![
        cursor_preview,
        remove_cursors,
        open_cursors_folder,
        browse_cursors,
        cursor_thumbnail,
        install_cursors,
        open_store_page,
    ]))
    .topics(topics![CURSOR_THEMES])
}
