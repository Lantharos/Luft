use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use anyhow::{Context, Result};
use luft_storage::btrfs::Volume;

use crate::state::{STATE, replace, state};

const FILE: &str = "damage";

fn counted() -> Result<u64> {
    Volume::at(Path::new(STATE))
        .and_then(|volume| volume.damage())
        .context("Asking for damage on the encrypted volume")
}

fn noted() -> Result<u64> {
    match fs::read_to_string(state(FILE)) {
        Ok(text) => Ok(text.trim().parse().unwrap_or_default()),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(0),
        Err(error) => Err(error).context("Reading the noted damage"),
    }
}

/// Whether btrfs found damage since [`note`], which an object of the builds may have.
pub fn found() -> Result<bool> {
    Ok(counted()? > noted()?)
}

/// Remembers the damage there is, once every object in use was checked and repaired.
pub fn note() -> Result<()> {
    replace(&state(FILE), counted()?.to_string().as_bytes())
}
