use std::fs::{self, File};
use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{Account, activation, devices, home, layout};
use crate::disk::unlock::{
    account::{self, Authority, DiskKeys, RECOVERY_FACTOR, recovery},
    keys,
};
use crate::paths;
use crate::system::secrets::secret::Secret;

fn encode_pending(phrase: &Secret, previous: Option<&Secret>) -> Secret {
    let mut bytes = phrase.bytes().to_vec();
    if let Some(previous) = previous {
        bytes.push(b'\n');
        bytes.extend_from_slice(previous.bytes());
    }
    Secret::new(bytes)
}

fn decode_pending(raw: &Secret) -> (Secret, Option<Secret>) {
    match raw.bytes().iter().position(|&byte| byte == b'\n') {
        Some(split) => (
            Secret::new(raw.bytes()[..split].to_vec()),
            Some(Secret::new(raw.bytes()[split + 1..].to_vec())),
        ),
        None => (Secret::new(raw.bytes().to_vec()), None),
    }
}

pub fn replace(uid: u32, authorization: &Secret, password: &Secret, phrase: &Secret) -> Result<()> {
    let owner = Account::read(uid)?;
    ensure!(
        super::password::authenticate(&owner.user, password, None)?
            == luft_sign_in_wire::Admission::Ready,
        "Confirm your account password"
    );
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
    let partition = super::device()?;
    let pending = root.join(".new-recovery");
    if pending.try_exists()? {
        resume(&owner, root, &credentials, &partition)?;
    }
    let private = account::verify_password(&owner.image(), &owner.id, &credentials.home)?;
    let (header, previous) = if owner.trusted_startup {
        let current = keys::recovery_key(authorization)?;
        owner.access(&partition, &current)?;
        (super::startup::metadata(&partition)?, Some(current))
    } else {
        (
            account::verify_password(&partition, &owner.id, &credentials.machine)?,
            None,
        )
    };
    ensure!(
        header.keyslots.len() < 32 && private.keyslots.len() < 32,
        "No space for a new recovery key"
    );
    ensure!(
        account::verify_recovery(&owner.image(), &phrase).is_err(),
        "Choose a new recovery key"
    );
    let record = encode_pending(&phrase, previous.as_ref());
    paths::write_private(&pending, record.bytes())?;
    File::open(root)?.sync_all()?;
    resume(&owner, root, &credentials, &partition)
}

pub(super) fn resume(
    owner: &Account,
    root: &Path,
    password: &DiskKeys,
    partition: &Path,
) -> Result<()> {
    let pending = root.join(".new-recovery");
    if !pending.try_exists()? {
        return Ok(());
    }
    let raw = Secret::new(fs::read(&pending)?);
    let (phrase, previous) = decode_pending(&raw);
    let phrase = keys::recovery_key(&phrase)?;
    let next = activation::personal(owner, &phrase)?;
    let image = owner.image();
    recovery::replace_phrase(&image, &owner.id, &password.home, &phrase)?;
    if owner.trusted_startup {
        let previous = keys::recovery_key(
            &previous.context("Missing previous recovery key for pending replacement")?,
        )?;
        let current = activation::personal(owner, &previous)?;
        recovery::replace_factor(
            partition,
            &owner.id,
            RECOVERY_FACTOR,
            Authority::PersonalRecovery(&current.machine),
            &next.machine,
        )?;
    } else {
        recovery::replace_factor(
            partition,
            &owner.id,
            RECOVERY_FACTOR,
            Authority::Password(&password.machine),
            &next.machine,
        )?;
    }
    owner.access(partition, &phrase)?;
    account::verify_recovery(&image, &phrase)?;
    devices::rotate(root, owner, password, partition)?;
    fs::remove_file(pending)?;
    File::open(root)?.sync_all()?;
    Ok(())
}
