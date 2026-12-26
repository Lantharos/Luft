//! Where builds keep what's in their files: once each, named by the SHA-256 of the content and
//! shared by every build that has it. A build itself is a small image that names them.
pub mod cleanup;
pub mod damage;
pub mod image;
pub mod objects;
pub mod space;

use std::fs::File;
use std::path::PathBuf;

use anyhow::{Context, Result};
use rustix::fs::syncfs;

use crate::state::{STATE, remove_folder, state};

/// Being written. It's only there while there may be objects that no image names.
const NEW: &str = "new";

pub fn objects() -> PathBuf {
    state("objects")
}

/// Notes that an image names every object there is.
pub fn settled() -> Result<()> {
    remove_folder(&objects().join(NEW))
}

/// Has everything written to the volume so far reach the drive.
pub fn flush() -> Result<()> {
    syncfs(File::open(STATE)?).context("Writing the system packages to the drive")
}
