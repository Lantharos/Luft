use std::fs::{self, File};
use std::io::{ErrorKind, Write};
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

/// The same, starting over from a damaged file, which stays beside it under another name.
pub fn recover<T: DeserializeOwned + Default>(path: &Path) -> Result<T> {
    read(path).or_else(|error| {
        if !error.is::<serde_json::Error>() {
            return Err(error);
        }
        let damaged = path.with_extension("json.damaged");
        eprintln!("{error:#}. It was kept as {}", damaged.display());
        fs::rename(path, damaged)?;
        Ok(T::default())
    })
}

fn replace(path: &Path, bytes: &[u8], keep: impl Fn(&File) -> std::io::Result<()>) -> Result<()> {
    let folder = path.parent().context("A calendar file has no folder")?;
    fs::create_dir_all(folder)?;
    let temporary = path.with_extension("json.new");
    let mut file = File::create(&temporary)?;
    file.write_all(bytes)?;
    keep(&file)?;
    fs::rename(&temporary, path)?;
    keep(&File::open(folder)?)?;
    Ok(())
}

/// Replaces what `path` holds in one go, so a crash leaves the old copy or the new one.
pub fn write<T: Serialize>(path: &Path, value: &T) -> Result<()> {
    replace(path, &serde_json::to_vec(value)?, |_| Ok(()))
}

/// The same for what's kept nowhere else: `bytes` are on the drive once this returns.
pub fn write_through(path: &Path, bytes: &[u8]) -> Result<()> {
    replace(path, bytes, File::sync_all)
}

pub fn remove(path: &Path) {
    if let Err(error) = fs::remove_file(path)
        && error.kind() != ErrorKind::NotFound
    {
        eprintln!("Couldn't remove {}: {error}", path.display());
    }
}
