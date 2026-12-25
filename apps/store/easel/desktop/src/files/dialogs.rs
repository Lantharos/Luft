use std::path::PathBuf;

use luft_app::portal::{FileChooser, Filter, uri_path};
use luft_i18n::t;
use serde::Deserialize;
use specta::Type;

use crate::l10n::L10N;

const OPENS: &[&str] = &[
    "easel", "png", "jpg", "jpeg", "webp", "avif", "gif", "bmp", "tif", "tiff", "heic", "heif",
    "psd", "pdf", "3fr", "arw", "cr2", "cr3", "crw", "dng", "erf", "iiq", "nef", "orf", "pef",
    "raf", "rw2",
];

#[derive(Deserialize, Type)]
pub struct Open {
    folder: Option<PathBuf>,
}

#[derive(Deserialize, Type)]
pub struct Save {
    name: String,
    folder: Option<PathBuf>,
    /// The kinds of file it can become, the one it's named as first.
    extensions: Vec<String>,
}

fn path_of(uri: &str) -> Option<String> {
    uri_path(uri).map(|path| path.to_string_lossy().into_owned())
}

pub async fn choose_open(Open { folder }: Open) -> Result<Vec<String>, String> {
    let name = t!(L10N, "easel-dialog-filter");
    FileChooser {
        title: &t!(L10N, "easel-dialog-open"),
        multiple: true,
        current_folder: folder.as_deref(),
        filters: vec![Filter {
            name: &name,
            patterns: OPENS
                .iter()
                .map(|extension| format!("*.{extension}"))
                .collect(),
        }],
        ..FileChooser::default()
    }
    .open()
    .await
    .map(|uris| uris.iter().filter_map(|uri| path_of(uri)).collect())
}

fn kind_name(extension: &str) -> String {
    match extension {
        "easel" => t!(L10N, "easel-dialog-documents"),
        _ => t!(L10N, "easel-dialog-files", kind = extension.to_uppercase()),
    }
}

fn patterns(extension: &str) -> Vec<String> {
    let extensions = match extension {
        "jpg" | "jpeg" => vec!["jpg", "jpeg"],
        _ => vec![extension],
    };
    extensions
        .iter()
        .map(|extension| format!("*.{extension}"))
        .collect()
}

pub async fn choose_save(
    Save {
        name,
        folder,
        extensions,
    }: Save,
) -> Result<Option<String>, String> {
    let kinds: Vec<String> = extensions.iter().map(|kind| kind_name(kind)).collect();
    FileChooser {
        title: &t!(L10N, "easel-dialog-save"),
        current_name: Some(&name),
        current_folder: folder.as_deref(),
        filters: kinds
            .iter()
            .zip(&extensions)
            .map(|(name, extension)| Filter {
                name,
                patterns: patterns(extension),
            })
            .collect(),
        ..FileChooser::default()
    }
    .save()
    .await
    .map(|uri| uri.and_then(|uri| path_of(&uri)))
}
