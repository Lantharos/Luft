use std::fs;
use std::path::{Path, PathBuf};

use anyhow::Result;

use super::account::SlotKey;
use super::luks::{self, Header};
use super::{keys, startup};
use crate::disk::{SystemDisk, home, login};
use crate::paths;
use crate::system::host::blocks;
use crate::system::secrets::keyring;
use crate::system::secrets::secret::Secret;

const SIGNED_IN: &str = "/run/trustd/startup-keys";

/// The volume the TPM opens at startup, once what's noted about its keys can be read.
pub fn device() -> Option<PathBuf> {
    if login::installed() {
        blocks::mount_at(home::STATE)?;
        login::device().ok()
    } else {
        Some(SystemDisk::find().ok()?.device())
    }
}

/// Where Luft notes what that volume's TPM keys are sealed to, always inside the volume.
pub fn state() -> PathBuf {
    if login::installed() {
        Path::new(home::STATE).join("startup")
    } else {
        PathBuf::from(paths::STATE)
    }
}

pub fn header(device: &Path) -> Result<Option<Header>> {
    luks::read(device, None, 0)
}

/// Whether the TPM opened the encrypted accounts' volume as this computer started.
pub fn opened_by_tpm(device: &Path) -> Result<bool> {
    Ok(login::installed() && startup::verified(device)?)
}

/// Keeps the key of someone's slot in memory until the computer restarts, so the TPM's keys
/// can follow a change to how the computer starts after they signed out.
pub fn remember(account: &str, key: &SlotKey) -> Result<()> {
    paths::ensure_private(SIGNED_IN)?;
    paths::write_private(&Path::new(SIGNED_IN).join(account), key.bytes())?;
    Ok(())
}

fn signed_in() -> Vec<Secret> {
    fs::read_dir(SIGNED_IN)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| fs::read(entry.path()).ok())
        .map(Secret::new)
        .collect()
}

pub fn key(device: &Path) -> Option<Secret> {
    let kept = if login::installed() {
        signed_in()
    } else {
        keys::escrowed()
            .into_iter()
            .chain(keyring::systemd_cached())
            .collect()
    };
    kept.into_iter().find(|key| keys::opens(device, None, key))
}
