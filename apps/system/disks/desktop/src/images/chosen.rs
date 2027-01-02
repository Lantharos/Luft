use std::path::Path;

use luft_app::portal::{self, FileChooser, Filter};
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::l10n::L10N;

const PATTERNS: &[&str] = &["*.iso", "*.img", "*.raw", "*.bin"];

/// A disk image to write to a drive.
#[derive(Serialize, Type)]
pub struct ChosenImage {
    path: String,
    name: String,
    size: u64,
}

impl ChosenImage {
    pub fn read(path: &Path) -> Result<Self, String> {
        let size = std::fs::metadata(path)
            .map_err(|error| error.to_string())?
            .len();
        Ok(Self {
            name: path
                .file_name()
                .map(|name| name.to_string_lossy().into_owned())
                .unwrap_or_default(),
            path: path.to_string_lossy().into_owned(),
            size,
        })
    }

    pub fn is_image(path: &Path) -> bool {
        path.is_file()
            && path
                .extension()
                .and_then(|extension| extension.to_str())
                .is_some_and(|extension| {
                    PATTERNS
                        .iter()
                        .any(|pattern| pattern[2..].eq_ignore_ascii_case(extension))
                })
    }
}

/// Where a disk image is saved unless somebody chooses another folder.
pub fn default_folder() -> String {
    gio::glib::user_special_dir(gio::glib::UserDirectory::Documents)
        .unwrap_or_else(gio::glib::home_dir)
        .to_string_lossy()
        .into_owned()
}

pub async fn choose() -> Result<Option<ChosenImage>, String> {
    let name = t!(L10N, "disks-image-filter");
    let filter = Filter {
        name: &name,
        patterns: PATTERNS.iter().map(|pattern| pattern.to_string()).collect(),
    };
    let Some(uri) = portal::open_file(&t!(L10N, "disks-image-choose"), filter).await? else {
        return Ok(None);
    };
    let path = portal::uri_path(&uri).ok_or_else(|| t!(L10N, "disks-image-not-local"))?;
    ChosenImage::read(&path).map(Some)
}

pub async fn choose_folder(current: &Path) -> Result<Option<String>, String> {
    let chosen = FileChooser {
        title: &t!(L10N, "disks-image-choose-folder"),
        current_folder: Some(current),
        ..FileChooser::default()
    }
    .open_folder()
    .await?;
    Ok(chosen
        .and_then(|uri| portal::uri_path(&uri))
        .map(|path| path.to_string_lossy().into_owned()))
}
