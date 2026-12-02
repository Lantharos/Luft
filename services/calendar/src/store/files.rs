use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use anyhow::{Context, Result};
use serde::Serialize;
use serde::de::DeserializeOwned;

/// What `path` holds, or the default when nothing was written there yet.
pub fn read<T: DeserializeOwned + Default>(path: &Path) -> Result<T> {
    match fs::read(path) {
        Ok(bytes) => {
            serde_json::from_slice(&bytes).with_context(|| format!("{} is damaged", path.display()))
        }
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(T::default()),
        Err(error) => Err(error.into()),
    }
}

/// Replaces what `path` holds in one go, so a crash leaves the old copy or the new one.
pub fn write<T: Serialize>(path: &Path, value: &T) -> Result<()> {
    let folder = path.parent().context("A calendar file has no folder")?;
    fs::create_dir_all(folder)?;
    let temporary = path.with_extension("json.new");
    fs::write(&temporary, serde_json::to_vec(value)?)?;
    fs::rename(&temporary, path)?;
    Ok(())
}

pub fn remove(path: &Path) {
    if let Err(error) = fs::remove_file(path)
        && error.kind() != ErrorKind::NotFound
    {
        eprintln!("Couldn't remove {}: {error}", path.display());
    }
}
