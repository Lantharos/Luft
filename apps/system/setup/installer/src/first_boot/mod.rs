pub mod fingerprint;
pub mod window;

use std::path::Path;

use anyhow::Result;

use crate::phase::{self, Phase};

pub fn finish(state_dir: &Path) -> Result<()> {
    window::forget(state_dir)?;
    Ok(std::fs::remove_file(phase::marker(state_dir))?)
}

pub fn expire(state_dir: &Path) -> Result<()> {
    if phase::detect(state_dir) != Phase::FirstBoot {
        return Ok(());
    }
    window::count_boot(state_dir)?;
    if window::is_open(state_dir) {
        return Ok(());
    }
    eprintln!("Setup wasn't finished in time, so it no longer opens at sign-in");
    finish(state_dir)
}
