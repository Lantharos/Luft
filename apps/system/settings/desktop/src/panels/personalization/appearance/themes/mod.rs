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
use luft_i18n::t;
use serde::Deserialize;

use archive::EXTENSION;
use files::{failed, shared_folders};
use settings::Source;
use store::Folders;

use crate::L10N;

#[derive(Deserialize)]
struct ThemeId {
    id: String,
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
