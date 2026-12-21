use std::fs::{self, File};
use std::path::Path;

use anyhow::{Result, ensure};

use super::{Account, devices, home, layout};
use crate::disk::unlock::{
    account::{self, DiskKeys, ENROLLMENT, recovery},
    keys,
};
use crate::paths;
use crate::system::secrets::secret::Secret;

pub fn replace(uid: u32, password: &Secret, phrase: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let owner = Account::read(uid)?;
    ensure!(
        owner.active()? && !owner.trusted_startup && !owner.changing().try_exists()?,
        "Sign in with your password on a password-unlocked computer first"
    );
    let credentials = DiskKeys::password(&owner.id, password)?;
    let phrase = keys::recovery_key(phrase)?;
    let mount = home::home(&owner.id).0;
    let root = Path::new(&mount);
    devices::reconcile(&owner, root, "")?;
    let pending = root.join(".new-recovery");
    let machine = account::verify_password(&super::device()?, &owner.id, &credentials.machine)?;
    let private = account::verify_password(&owner.image(), &owner.id, &credentials.home)?;
    if pending.try_exists()? {
        resume(&owner, root, &credentials)?;
    }
    ensure!(
        machine.keyslots.len() < 32 && private.keyslots.len() < 32,
        "No space for a new recovery key"
    );
    ensure!(
        account::verify_recovery(&owner.image(), &phrase).is_err(),
        "Choose a new recovery key"
    );
    paths::write_private(&pending, phrase.bytes())?;
    File::open(root)?.sync_all()?;
    resume(&owner, root, &credentials)
}

pub(super) fn resume(owner: &Account, root: &Path, password: &DiskKeys) -> Result<()> {
    let pending = root.join(".new-recovery");
    if !pending.try_exists()? {
        return Ok(());
    }
    ensure!(!owner.trusted_startup, "Unexpected recovery change");
    let phrase = keys::recovery_key(&Secret::new(fs::read(&pending)?))?;
    let seed = DiskKeys::recovery_seed(&owner.id, &phrase);
    let next = DiskKeys::from_seed(&owner.id, &seed, ENROLLMENT)?;
    let image = owner.image();
    let partition = super::device()?;
    recovery::replace_phrase(&image, &owner.id, &password.home, &phrase)?;
    recovery::replace_authority(&image, &owner.id, &password.home, &next.home)?;
    recovery::replace_authority(&partition, &owner.id, &password.machine, &next.machine)?;
    owner.access(&partition, &phrase)?;
    account::verify_recovery(&image, &phrase)?;
    paths::write_private(&devices::authority(root), seed.bytes())?;
    File::open(root)?.sync_all()?;
    fs::remove_file(pending)?;
    File::open(root)?.sync_all()?;
    Ok(())
}
