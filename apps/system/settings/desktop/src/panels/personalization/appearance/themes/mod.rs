mod archive;
mod files;
mod keys;
mod library;
pub mod native;
mod ops;
mod palette;
mod settings;
mod store;

use std::path::PathBuf;

use luft_app::portal::{self, FileChooser, Filter};
use luft_app::{Commands, Empty, Events};
use luft_i18n::t;
use sabine::{AppEvent, SabineWindow};
use serde::Deserialize;
use specta::Type;

use archive::EXTENSION;
use files::{failed, shared_folders};
use library::Themes;
use ops::Snapshot;
use settings::Source;
use store::Folders;

use crate::L10N;

const THEMES_CHANGED: AppEvent<Themes> = AppEvent::new("appearance.themes");

#[derive(Deserialize, Type)]
struct ThemeId {
    id: String,
}

#[derive(Deserialize, Type)]
struct NewTheme {
    name: String,
}

#[derive(Deserialize, Type)]
struct Rename {
    id: String,
    name: String,
}

#[derive(Deserialize, Type)]
struct ThemeArchive {
    uri: String,
}

#[derive(Deserialize, Type)]
struct FromWallpaper {
    path: String,
    name: String,
}

async fn blocking<T, F>(work: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(&Source, &Folders) -> Result<T, String> + Send + 'static,
{
    tokio::task::spawn_blocking(move || work(&Source::system()?, &Folders::system()))
        .await
        .map_err(failed)?
}

async fn changing<T, F>(events: Events, work: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(&Source, &Folders) -> Result<T, String> + Send + 'static,
{
    blocking(move |source, folders| {
        let result = work(source, folders)?;
        events.emit(THEMES_CHANGED, library::list(source, folders));
        Ok(result)
    })
    .await
}

fn filter(name: &str) -> Filter<'_> {
    Filter {
        name,
        patterns: vec![format!("*.{EXTENSION}")],
    }
}

async fn export(ThemeId { id }: ThemeId) -> Result<bool, String> {
    let theme = blocking(move |_, folders| folders.find(&id)).await?;
    let title = t!(L10N, "desktop-themes-export-title");
    let filter_name = t!(L10N, "desktop-themes-filter");
    let file_name = format!("{}.{EXTENSION}", theme.name);
    let chosen = FileChooser {
        title: &title,
        filters: vec![filter(&filter_name)],
        current_name: Some(&file_name),
        ..FileChooser::default()
    }
    .save()
    .await?;
    let Some(target) = chosen.as_deref().and_then(portal::uri_path) else {
        return Ok(false);
    };
    blocking(move |_, _| archive::export(&theme.name, &theme.settings, &target, &shared_folders()))
        .await?;
    Ok(true)
}

async fn import_path() -> Result<Option<PathBuf>, String> {
    let title = t!(L10N, "desktop-themes-import-title");
    let filter_name = t!(L10N, "desktop-themes-filter");
    let chosen = portal::open_file(&title, filter(&filter_name)).await?;
    Ok(chosen.as_deref().and_then(portal::uri_path))
}

async fn import(events: Events, Empty {}: Empty) -> Result<Option<String>, String> {
    let Some(archive) = import_path().await? else {
        return Ok(None);
    };
    changing(events, move |source, folders| {
        archive::install(source, folders, &archive)
    })
    .await
    .map(Some)
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&THEMES_CHANGED)
        .command_async("appearance_themes", |Empty {}| {
            blocking(|source, folders| Ok(library::list(source, folders)))
        })
        .with_async(
            "appearance_theme_save",
            events,
            |events, NewTheme { name }| {
                changing(events, move |source, folders| {
                    ops::save(source, folders, &name)
                })
            },
        )
        .with_async(
            "appearance_theme_update",
            events,
            |events, ThemeId { id }| {
                changing(events, move |source, folders| {
                    ops::update(source, folders, &id)
                })
            },
        )
        .with_async(
            "appearance_theme_rename",
            events,
            |events, Rename { id, name }| {
                changing(events, move |_, folders| ops::rename(folders, &id, &name))
            },
        )
        .with_async(
            "appearance_theme_duplicate",
            events,
            |events, ThemeId { id }| {
                changing(events, move |_, folders| {
                    let name = t!(L10N, "desktop-themes-copy", name = folders.find(&id)?.name);
                    ops::duplicate(folders, &id, &name)
                })
            },
        )
        .with_async(
            "appearance_theme_delete",
            events,
            |events, ThemeId { id }| changing(events, move |_, folders| ops::delete(folders, &id)),
        )
        .with_async(
            "appearance_theme_apply",
            events,
            |events, ThemeId { id }| {
                changing(events, move |source, folders| {
                    ops::apply(source, folders, &id)
                })
            },
        )
        .with_async(
            "appearance_theme_restore",
            events,
            |events, snapshot: Snapshot| {
                changing(events, move |source, folders| {
                    ops::restore(source, folders, &snapshot)
                })
            },
        )
        .with_async(
            "appearance_import_theme",
            events,
            |events, ThemeArchive { uri }| {
                changing(events, move |source, folders| {
                    let path = portal::uri_path(&uri)
                        .ok_or_else(|| t!(L10N, "desktop-themes-unreadable"))?;
                    archive::install(source, folders, &path).map(drop)
                })
            },
        )
        .with_async(
            "appearance_theme_from_wallpaper",
            events,
            |events, FromWallpaper { path, name }| {
                changing(events, move |source, folders| {
                    ops::from_wallpaper(source, folders, &PathBuf::from(path), &name)
                })
            },
        )
        .command_async("appearance_theme_export", export)
        .with_async("appearance_theme_import", events, import)
}
