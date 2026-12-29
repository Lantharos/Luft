mod encryption;
pub mod home;
pub mod layout;
pub mod login;
pub mod unclaimed;
pub mod unlock;

use std::path::PathBuf;

use anyhow::{Context, Result};

use crate::system::firmware::tpm::Tpm;
use crate::system::host::blocks;
use unlock::{keys, seal, startup};

const PHYSICAL_ROOTS: [&str; 2] = ["/sysroot", "/"];

pub struct SystemDisk {
    pub partition: String,
    pub source: PathBuf,
}

impl SystemDisk {
    pub fn find() -> Result<Self> {
        let source = PHYSICAL_ROOTS
            .into_iter()
            .filter_map(blocks::mount_at)
            .map(|mount| mount.source)
            .find(|source| source.starts_with("/dev"))
            .context("The system disk couldn't be found.")?;
        let partition =
            blocks::kernel_name(&source).context("The system disk couldn't be found.")?;
        Ok(Self { partition, source })
    }

    pub fn device(&self) -> PathBuf {
        blocks::device(&self.partition)
    }
}

pub struct DiskStatus {
    pub device: String,
    pub encrypted: bool,
    pub recovery_users: Vec<String>,
    pub kept_homes: Vec<login::people::Kept>,
    pub encryption_compliant: bool,
    pub tpm_unlocks: bool,
    pub unlock: Vec<&'static str>,
    pub secure_boot_changed: bool,
}

pub fn status(tpm: &Tpm) -> Option<DiskStatus> {
    let encrypted = login::installed();
    let device = if encrypted {
        login::device_fast().ok()?
    } else {
        SystemDisk::find().ok()?.device()
    };
    let header = encrypted.then(|| startup::metadata(&device).ok()).flatten();
    let trusted = header
        .as_ref()
        .is_some_and(|header| matches!(startup::required(header), Ok(true)));
    let (recovery_users, complete) = header
        .as_ref()
        .and_then(|header| login::recovery_users(header).ok())
        .unwrap_or_default();
    let kept_homes = encrypted
        .then(login::people::kept)
        .and_then(Result::ok)
        .unwrap_or_default();
    let rules = luft_policy::Policy::load().encryption;
    let encryption_compliant =
        (!rules.needs_recovery() || complete) && (!rules.trusted_startup_required || trusted);
    Some(DiskStatus {
        device: device.display().to_string(),
        encrypted,
        recovery_users,
        kept_homes,
        encryption_compliant,
        tpm_unlocks: keys::unavailable_reason(tpm).is_none(),
        unlock: trusted.then_some("tpm").into_iter().collect(),
        secure_boot_changed: seal::secure_boot_changed(),
    })
}
