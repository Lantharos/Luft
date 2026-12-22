use std::fs::{self, File};
use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{Account, activation, devices, home, layout};
use crate::disk::unlock::{
    account::{self, Authority, DiskKeys, RECOVERY_FACTOR, recovery},
    keys,
};
use crate::paths;
use crate::system::secrets::{passbox, secret::Secret};

pub fn replace(uid: u32, authorization: &Secret, password: &Secret, phrase: &Secret) -> Result<()> {
    let owner = Account::read(uid)?;
    let credentials = DiskKeys::password(&owner.id, password)?;
    let phrase = keys::recovery_key(phrase)?;
    let _lock = layout::wait_claim()?;
    let owner = Account::read(uid)?;
    ensure!(
        owner.active()? && !owner.changing().try_exists()?,
        "Sign in with your password first"
    );
    let mount = home::home(&owner.id).0;
    let root = Path::new(&mount);
    devices::reconcile(&owner, root, "")?;
    let pending = root.join(".new-recovery");
    let partition = super::device()?;
    let private = account::verify_password(&owner.image(), &owner.id, &credentials.home)?;
    let machine = if owner.trusted_startup {
        let current = activation::personal(&owner, authorization)?;
        owner.access(&partition, authorization)?;
        let header = super::startup::metadata(&partition)?;
        ensure!(
            header.keyslots.len() < 32 && private.keyslots.len() < 32,
            "No space for a new recovery key"
        );
        ensure!(
            account::verify_recovery(&owner.image(), &phrase).is_err(),
            "Choose a new recovery key"
        );
        let next = activation::personal(&owner, &phrase)?;
        recovery::replace_factor(
            &partition,
            &owner.id,
            RECOVERY_FACTOR,
            Authority::PersonalRecovery(&current.machine),
            &next.machine,
        )?;
        header
    } else {
        let header = account::verify_password(&partition, &owner.id, &credentials.machine)?;
        if pending.try_exists()? {
            resume(&owner, root, &credentials)?;
        }
        ensure!(
            header.keyslots.len() < 32 && private.keyslots.len() < 32,
            "No space for a new recovery key"
        );
        ensure!(
            account::verify_recovery(&owner.image(), &phrase).is_err(),
            "Choose a new recovery key"
        );
        header
    };
    let _ = machine;
    let sealed = passbox::seal_with_key(&phrase, &credentials.home, owner.id.as_bytes())?;
    paths::write_private(&pending, &sealed)?;
    File::open(root)?.sync_all()?;
    resume(&owner, root, &credentials)
}

pub(super) fn resume(owner: &Account, root: &Path, password: &DiskKeys) -> Result<()> {
    let pending = root.join(".new-recovery");
    if !pending.try_exists()? {
        return Ok(());
    }
    let sealed = fs::read(&pending)?;
    let decrypted = passbox::open_with_key(&sealed, &password.home, owner.id.as_bytes())
        .context("Could not unlock pending recovery key")?;
    let phrase = keys::recovery_key(&decrypted)?;
    let next = activation::personal(owner, &phrase)?;
    let image = owner.image();
    let partition = super::device()?;
    recovery::replace_phrase(&image, &owner.id, &password.home, &phrase)?;
    if !owner.trusted_startup {
        recovery::replace_factor(
            &partition,
            &owner.id,
            RECOVERY_FACTOR,
            Authority::Password(&password.machine),
            &next.machine,
        )?;
    }
    owner.access(&partition, &phrase)?;
    account::verify_recovery(&image, &phrase)?;
    devices::rotate(root, owner, password)?;
    fs::remove_file(pending)?;
    File::open(root)?.sync_all()?;
    Ok(())
}
