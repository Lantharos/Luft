use anyhow::{Context, Result, ensure};

use super::{keys, luks};
use crate::disk::SystemDisk;
use crate::system::firmware::tpm;
use crate::system::secrets::secret::Secret;

/// Gives the disk a new recovery key. The one before it goes once the new one opens the disk and
/// its copy is written, and stays when anything goes wrong until then.
pub fn renew(disk: &SystemDisk, unlock: &Secret, before: &luks::Header) -> Result<Secret> {
    let device = disk.device();
    let recovery = keys::generate_recovery_key()?;
    let slot = keys::add_keyslot(&device, unlock, &recovery, before)?;
    let keeps_copy = tpm::detect().usable;
    let ready = || {
        keys::add_recovery_token(&device, slot)?;
        ensure!(
            keys::opens_slot(&device, slot, &recovery),
            "The new recovery key doesn't open the disk"
        );
        if keeps_copy {
            keys::prepare_escrow(&recovery)?;
        }
        let removed = keys::remove_tokens(&device, before, luks::RECOVERY);
        let old = before.slots_of(luks::RECOVERY);
        let left = header(disk)?.keyslots;
        if old.iter().any(|slot| left.contains(slot)) {
            removed?;
        }
        Ok(())
    };
    if let Err(error) = ready() {
        keys::discard_prepared_escrow();
        withdraw(disk, slot)?;
        return Err(error);
    }
    if !keeps_copy {
        keys::forget_escrow();
    } else if let Err(error) = keys::use_prepared_escrow() {
        eprintln!("Couldn't keep a copy of the new recovery key: {error:#}");
        keys::forget_escrow();
    }
    Ok(recovery)
}

/// Takes back a first recovery key nobody has seen yet.
pub fn take_back(disk: &SystemDisk) -> Result<()> {
    keys::remove_tokens(&disk.device(), &header(disk)?, luks::RECOVERY)?;
    keys::forget_escrow();
    Ok(())
}

fn header(disk: &SystemDisk) -> Result<luks::Header> {
    disk.header()?.context("The disk lost its encryption")
}

fn withdraw(disk: &SystemDisk, slot: u32) -> Result<()> {
    keys::remove_slot(&disk.device(), &header(disk)?, slot)
}
