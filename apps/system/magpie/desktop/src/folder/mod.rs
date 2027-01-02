pub mod kinds;

use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use specta::Type;

use kinds::Kind;

#[derive(Clone, Deserialize, Serialize, Type)]
pub struct Item {
    pub path: String,
    name: String,
    pub kind: Kind,
    /// In milliseconds since 1970.
    pub modified: i64,
    pub size: u64,
}

#[derive(Serialize, Type)]
pub struct Folder {
    path: String,
    name: String,
}

#[derive(Serialize, Type)]
pub struct Listing {
    folder: String,
    items: Vec<Item>,
    folders: Vec<Folder>,
}

/// The folder to show for a path, which is the one a file is in.
pub fn around(path: &Path) -> Option<PathBuf> {
    if path.is_dir() {
        return Some(path.to_path_buf());
    }
    path.parent().map(Path::to_path_buf)
}

pub fn list(folder: &Path) -> Result<Listing, String> {
    let mut items = Vec::new();
    let mut folders = Vec::new();
    for entry in fs::read_dir(folder)
        .map_err(|error| error.to_string())?
        .flatten()
    {
        let path = entry.path();
        if path.is_dir() {
            folders.extend(subfolder(&path));
        } else {
            items.extend(item(&path));
        }
    }
    Ok(Listing {
        folder: folder.to_string_lossy().into_owned(),
        items,
        folders,
    })
}

fn subfolder(path: &Path) -> Option<Folder> {
    let name = path.file_name()?.to_string_lossy().into_owned();
    (!name.starts_with('.')).then(|| Folder {
        path: path.to_string_lossy().into_owned(),
        name,
    })
}

pub fn item(path: &Path) -> Option<Item> {
    let name = path.file_name()?.to_string_lossy().into_owned();
    if name.starts_with('.') {
        return None;
    }
    let kind = kinds::kind(path)?;
    let metadata = fs::metadata(path).ok().filter(fs::Metadata::is_file)?;
    Some(Item {
        path: path.to_string_lossy().into_owned(),
        name,
        kind,
        modified: metadata.mtime() * 1000 + metadata.mtime_nsec() / 1_000_000,
        size: metadata.len(),
    })
}
