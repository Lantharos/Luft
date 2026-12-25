//! Which drive a machine writes to, and copying drives by sharing their blocks.

use std::path::{Path, PathBuf};

use anyhow::Result;

use super::{DISK, Hub, SLEEP, SLEEP_SETUP, THROWAWAY};
use crate::config::new_id;
use crate::files;
use crate::host::Host;
use crate::qemu;
use crate::qemu::args;
use crate::qemu::setup::{Keep, Setup};

const DISK_PARTIAL: &str = "disk.partial";
const BASE: &str = "base-";

/// The drive that has everything a machine wrote so far.
pub fn current(hub: &Hub, id: &str) -> Result<PathBuf> {
    let folder = hub.paths.machine(id);
    let keep = match hub.run(id)? {
        Some(run) => run.setup.keep,
        None if folder.join(SLEEP).exists() => Setup::load(&folder.join(SLEEP_SETUP))?.keep,
        None => Keep::Kept,
    };
    let throwaway = folder.join(THROWAWAY);
    Ok(if keep == Keep::Throwaway && throwaway.exists() {
        throwaway
    } else {
        folder.join(DISK)
    })
}

/// Copies a drive into `to` as its disk, along with the drives beside it
/// that it grows from, so the copy needs nothing that can go with the
/// machine or snapshot it was made of. `to`'s own disk is replaced last.
async fn copy_drive(drive: &Path, to: &Path) -> Result<()> {
    let chain = qemu::chain(drive).await?;
    let own = chain
        .iter()
        .take_while(|link| link.parent() == drive.parent())
        .count();
    let copies: Vec<PathBuf> = (0..own)
        .map(|level| match level {
            0 => to.join(DISK_PARTIAL),
            _ => to.join(format!("{BASE}{}.qcow2", new_id())),
        })
        .collect();
    for (level, copy) in copies.iter().enumerate().rev() {
        files::clone(&chain[level], copy)?;
        if let Some(backing) = copies.get(level + 1) {
            qemu::rebase(copy, backing).await?;
        }
    }
    std::fs::rename(&copies[0], to.join(DISK))?;
    for entry in std::fs::read_dir(to)? {
        let path = entry?.path();
        let base = path
            .file_name()
            .is_some_and(|name| name.to_string_lossy().starts_with(BASE));
        if base && !copies.contains(&path) {
            files::remove_file(&path)?;
        }
    }
    Ok(())
}

/// Copies a machine's drive, firmware settings and TPM from one folder to another.
pub async fn copy(from: &Path, drive: &Path, to: &Path, host: &Host) -> Result<()> {
    files::drive_folder(to)?;
    copy_drive(drive, to).await?;
    files::clone(&args::vars_file(from, host), &args::vars_file(to, host))?;
    if from.join("tpm").is_dir() {
        files::remove(&to.join("tpm"))?;
        files::clone_tree(&from.join("tpm"), &to.join("tpm"))?;
    }
    Ok(())
}
