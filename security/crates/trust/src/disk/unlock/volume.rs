use std::fs;
use std::path::{Path, PathBuf};

use anyhow::Result;

use super::account::SlotKey;
use super::keys;
use super::luks::{self, Header};
use crate::disk::{home, login};
use crate::paths;
use crate::system::host::blocks;
use crate::system::secrets::secret::Secret;

const SIGNED_IN: &str = "/run/trustd/startup-keys";

/// The encrypted accounts' volume, once what's noted about its keys can be read.
pub fn device() -> Option<PathBuf> {
    blocks::mount_at(home::STATE)?;
    login::device().ok()
}

/// Where Luft notes what that volume's TPM keys are sealed to, always inside the volume.
pub fn state() -> PathBuf {
    Path::new(home::STATE).join("startup")
}

pub fn header(device: &Path) -> Result<Option<Header>> {
    luks::read(device, None, 0)
}

/// Keeps the key of someone's slot in memory until the computer restarts, so the TPM's keys
/// can follow a change to how the computer starts after they signed out.
pub fn remember(account: &str, key: &SlotKey) -> Result<()> {
    paths::ensure_private(SIGNED_IN)?;
    paths::write_private(&Path::new(SIGNED_IN).join(account), key.bytes())?;
    Ok(())
}

pub fn key(device: &Path) -> Option<Secret> {
    fs::read_dir(SIGNED_IN)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| fs::read(entry.path()).ok())
        .map(Secret::new)
        .find(|key| keys::opens(device, None, key))
}
