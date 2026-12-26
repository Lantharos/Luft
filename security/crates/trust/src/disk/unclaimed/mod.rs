mod initrd;
pub mod temporary;

use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};

use super::SystemDisk;
use super::rekey;
use super::unlock::keys::{self, SHORTEST_PASSPHRASE};
use super::unlock::{luks, seal};
use crate::errors::{Unsupported, WrongKey};
use crate::paths;
use crate::system::secrets::secret::Secret;

pub use initrd::open_in_initrd;

const MAPPING: &str = "luft-installing";
const WAITING: &str = "/var/lib/installer/unclaimed";
const OWNER_KEY: &str = "owner-key";

pub fn format(partition: &Path) -> Result<PathBuf> {
    let key = temporary::format(partition)?;
    luks::open_persistent(partition, MAPPING, &key)?;
    Ok(Path::new("/dev/mapper").join(MAPPING))
}

pub fn seal_when_possible() -> Result<()> {
    let disk = SystemDisk::find()?;
    let Some(header) = disk.header()? else {
        return Ok(());
    };
    let Some(key) = temporary::carried(&header) else {
        return Ok(());
    };
    if keys::tpm_unavailable_reason().is_some() {
        return Ok(());
    }
    let device = disk.device();
    keys::escrow(&key)?;
    seal::enroll(&device, &key, &Secret::default())?;
    temporary::stop_carrying(&device, &header)?;
    eprintln!("Sealed the disk's temporary key to this computer's TPM");
    Ok(())
}

/// The recovery key an unfinished takeover already gave the disk.
pub fn owner_key() -> Option<Secret> {
    Path::new(WAITING)
        .exists()
        .then(|| std::fs::read(paths::state(OWNER_KEY)).ok())?
        .map(Secret::new)
}

pub fn follow_up() -> Result<()> {
    let kept = paths::state(OWNER_KEY);
    if kept.exists() && !Path::new(WAITING).exists() {
        std::fs::remove_file(kept)?;
    }
    Ok(())
}

fn hand_over(
    device: &Path,
    header: &luks::Header,
    temporary_key: &Secret,
    recovery_key: &Secret,
    passphrase: &Secret,
) -> Result<()> {
    paths::ensure_private(paths::STATE)?;
    paths::write_private(&paths::state(OWNER_KEY), recovery_key.bytes())?;
    let read = || luks::read(device, None, 0)?.context("The disk lost its encryption");
    keys::remove_tokens(device, header, luks::RECOVERY)?;
    for slot in header.passphrase_slots() {
        keys::remove_slot(device, header, slot)?;
    }
    let slot = keys::add_keyslot(device, temporary_key, recovery_key, &read()?)?;
    keys::add_recovery_token(device, slot)?;
    if !passphrase.is_empty() {
        keys::add_keyslot(device, recovery_key, passphrase, &read()?)?;
    }
    let header = read()?;
    keys::remove_tokens(device, &header, luks::TPM2)?;
    temporary::remove(device, &header)
}

pub fn claim(recovery_key: &Secret, passphrase: &Secret) -> Result<()> {
    let recovery_key = keys::recovery_key(recovery_key)?;
    let tpm = keys::tpm_unavailable_reason().is_none();
    if (!tpm || !passphrase.is_empty()) && passphrase.text().chars().count() < SHORTEST_PASSPHRASE {
        bail!(Unsupported(format!(
            "Choose a passphrase of at least {SHORTEST_PASSPHRASE} characters."
        )));
    }
    let disk = SystemDisk::find()?;
    let device = disk.device();
    let header = disk
        .header()?
        .context(Unsupported("The disk isn't encrypted.".to_owned()))?;
    let opens = |key: &Secret| keys::opens(&device, None, key);
    if let Some(temporary_key) = temporary::key(&header).filter(opens) {
        hand_over(&device, &header, &temporary_key, &recovery_key, passphrase)?;
    } else {
        if !opens(&recovery_key) {
            bail!(WrongKey);
        }
        if !passphrase.is_empty() && !opens(passphrase) {
            bail!(Unsupported(
                "Enter the passphrase you chose before the restart.".to_owned()
            ));
        }
        if header.has(temporary::TOKEN) {
            temporary::remove(&device, &header)?;
        }
    }
    if tpm {
        keys::escrow(&recovery_key)?;
    } else {
        keys::forget_escrow();
    }
    rekey::start(&disk, &recovery_key, passphrase, tpm)
}
