pub mod index;

use std::path::{Path, PathBuf};

use adler::command;

/// What a folder has in it.
#[adler::data]
pub struct Entry {
    path: PathBuf,
    name: String,
    folder: bool,
}

/// The files and folders right in a folder, folders first.
#[command]
pub async fn list(folder: PathBuf) -> adler::Result<Vec<Entry>> {
    Ok(adler::blocking(move || read(&folder)).await?)
}

fn read(folder: &Path) -> std::io::Result<Vec<Entry>> {
    let mut entries: Vec<Entry> = std::fs::read_dir(folder)?
        .flatten()
        .filter(|entry| entry.file_name() != ".git")
        .map(|entry| {
            let path = entry.path();
            Entry {
                name: entry.file_name().to_string_lossy().into(),
                folder: path.is_dir(),
                path,
            }
        })
        .collect();
    entries.sort_by_cached_key(|entry| (!entry.folder, entry.name.to_lowercase()));
    Ok(entries)
}
