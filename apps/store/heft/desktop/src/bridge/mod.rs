pub(crate) mod files;
mod hand;
mod params;

use std::path::PathBuf;

use luft_app::portal::{self, FileChooser, Filter, uri_path};
use luft_app::{Commands, Empty, settings};
use sabine::SabineWindow;
use serde_json::Value;

use crate::library::{self, disk, scan, trash};
use crate::state;
use params::*;

fn paths(uris: Vec<String>) -> Vec<String> {
    uris.iter()
        .filter_map(|uri| uri_path(uri))
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

const SETTINGS: [&str; 2] = ["settings", "state"];

fn settings_file(name: &str) -> Result<PathBuf, String> {
    SETTINGS
        .contains(&name)
        .then(|| luft_app::folders::config(crate::APP_ID).join(format!("{name}.json")))
        .ok_or_else(|| format!("{name} is not a settings file"))
}

fn patterns(kind: Kind) -> Vec<String> {
    let pdf = ["*.pdf", "*.PDF"];
    let image = [
        "*.png", "*.jpg", "*.jpeg", "*.webp", "*.gif", "*.avif", "*.PNG", "*.JPG", "*.JPEG",
    ];
    match kind {
        Kind::Pdf => pdf.map(String::from).to_vec(),
        Kind::Image => image.map(String::from).to_vec(),
        Kind::Importable => pdf
            .iter()
            .chain(image.iter())
            .map(|pattern| pattern.to_string())
            .collect(),
    }
}

async fn choose(
    Choose {
        kind,
        title,
        filter,
    }: Choose,
) -> Result<Vec<String>, String> {
    let chooser = FileChooser {
        title: &title,
        filters: vec![Filter {
            name: &filter,
            patterns: patterns(kind),
        }],
        multiple: true,
        ..FileChooser::default()
    };
    Ok(paths(chooser.open().await?)
        .into_iter()
        .inspect(|path| files::allow_read(std::path::Path::new(path)))
        .collect())
}

async fn choose_save(request: ChooseSave) -> Result<Option<String>, String> {
    let file_name = format!("{}.{}", request.name, request.extension);
    let documents = dirs::document_dir();
    let chooser = FileChooser {
        title: &request.title,
        filters: vec![Filter {
            name: &request.filter,
            patterns: vec![format!("*.{}", request.extension)],
        }],
        current_name: Some(&file_name),
        current_folder: documents.as_deref(),
        ..FileChooser::default()
    };
    Ok(chooser
        .save()
        .await?
        .and_then(|uri| uri_path(&uri))
        .inspect(|path| files::allow_write(path))
        .map(|path| path.to_string_lossy().into_owned()))
}

const PEN_SETTINGS: &str = "luft-settings:pen";

async fn open_pen_settings(Empty {}: Empty) -> Result<(), String> {
    portal::open_uri(PEN_SETTINGS, None).await
}

pub fn register(window: SabineWindow) -> SabineWindow {
    crate::processing::register(crate::recording::register(crate::handwriting::register(
        crate::camera::register(files::register(window)),
    )))
    .command_async("app_state", |Empty {}| state::app_state())
    .command_async("resolve_arguments", state::launch_paths)
    .command("library", |Empty {}| scan::library())
    .command("remove", |Path { path }| {
        disk::remove(&library::resolve(&path)?)
    })
    .command("rename", |Transfer { from, to }| {
        disk::rename(&library::resolve(&from)?, &library::resolve(&to)?)
    })
    .command("share", |Transfer { from, to }| {
        disk::share(&library::resolve(&from)?, &library::resolve(&to)?)
    })
    .command("import_file", |Import { source, to }| {
        let source = std::path::Path::new(&source);
        if !files::is_read_allowed(source) {
            return Err("That file wasn't chosen to be imported".to_owned());
        }
        disk::copy_in(source, &library::resolve(&to)?)
    })
    .command("trash_put", |Path { path }| trash::put(&path))
    .command("trash_list", |Empty {}| trash::list())
    .command("trash_restore", |Restore { id, to }| {
        trash::restore(&id, &to)
    })
    .command("trash_purge", |Id { id }| trash::purge(&id))
    .command_async("choose_files", choose)
    .command_async("choose_save", choose_save)
    .command_async("open_pen_settings", open_pen_settings)
    .command_async("pen_hand", |Empty {}| hand::pen_hand())
    .command("settings_load", |Name { name }| {
        Ok(settings::read::<Value>(&settings_file(&name)?))
    })
    .command("settings_save", |Settings { name, value }| {
        settings::write(&settings_file(&name)?, &value)
    })
}
