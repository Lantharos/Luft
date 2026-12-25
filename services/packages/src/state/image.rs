use std::fs;
use std::process::Command;

use anyhow::{Context, Result};

use super::manifest::Declared;
use crate::build::declared::sysusers;
use crate::command::text;

const SYSUSERS: &str = "/usr/lib/sysusers.d/";

/// What the running image's own packages have in /etc and /var, and the users and groups they
/// make. The extension leaves the image's package database as it is.
pub fn declared() -> Result<Declared> {
    let files = text(Command::new("rpm").args(["-qa", "--queryformat", "[%{FILENAMES}\\n]"]))
        .context("Listing what belongs to Luft itself")?;
    let mut declared = Declared::default();
    for path in files.lines() {
        if path.starts_with("/etc/") || path.starts_with("/var/") {
            declared.paths.insert(path.to_owned());
        } else if path.starts_with(SYSUSERS) {
            for line in fs::read_to_string(path).unwrap_or_default().lines() {
                sysusers(line, &mut declared);
            }
        }
    }
    Ok(declared)
}
