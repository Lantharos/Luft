use std::fs::{self, File};
use std::path::Path;

use anyhow::{Result, ensure};

use super::{Account, DIRECTORY, PRIVATE, device, devices, home, layout, startup};
use crate::disk::unlock::{account, keys, luks};
use crate::paths;
use crate::system::secrets::secret::Secret;

fn eligible(header: &luks::Header, owner: &Account) -> Result<()> {
    ensure!(
        header.passphrase_slots().is_empty()
            && header.reencrypting.is_none()
            && header.tokens.iter().all(|(_, token)| {
                token.kind == luks::TPM2
                    || (token.kind == account::TOKEN
                        && token.account == owner.id
                        && token.keyslots.len() <= 1)
            }),
        "Enable trusted startup before adding other accounts"
    );
    Ok(())
}

pub(super) fn enable(mut owner: Account, phrase: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let mount = home::home(&owner.id).0;
    let root = Path::new(&mount);
    ensure!(
        owner.active()?
            && !owner.trusted_startup
            && !owner.changing().try_exists()?
            && !root.join(".new-recovery").try_exists()?
            && !devices::pending_rotation(root).try_exists()?
            && !Path::new(PRIVATE).join(".provision").try_exists()?,
        "Finish the pending storage change first"
    );
    devices::reconcile(&owner, root, "")?;
    let partition = device()?;
    let phrase = keys::recovery_key(phrase)?;
    let access = owner.access(&partition, &phrase)?;
    account::verify_recovery(&owner.image(), &phrase)?;
    let home_enrollment = devices::enrollment_home_key(&owner, root)?;
    eligible(&startup::metadata(&partition)?, &owner)?;
    startup::enroll(&partition, &access)?;
    owner.trusted_startup = true;
    paths::write_private(&root.join(".trusting"), home_enrollment.bytes())?;
    File::open(root)?.sync_all()?;
    paths::write_private(
        &Path::new(DIRECTORY).join(owner.uid.to_string()),
        &serde_json::to_vec(&owner)?,
    )?;
    File::open(DIRECTORY)?.sync_all()?;
    resume(&owner, root, &partition)
}

pub(super) fn pending_enrollment(owner: &Account) -> Result<bool> {
    match owner.verify() {
        Ok(()) => Ok(false),
        Err(_) if owner.trusted_startup => {
            let mut original = owner.clone();
            original.trusted_startup = false;
            original.verify()?;
            Ok(true)
        }
        Err(error) => Err(error),
    }
}

pub(super) fn resume(owner: &Account, root: &Path, partition: &Path) -> Result<()> {
    let intent = root.join(".trusting");
    if !owner.trusted_startup || !intent.try_exists()? {
        return Ok(());
    }
    if pending_enrollment(owner)? {
        paths::write_private(&Path::new(PRIVATE).join(&owner.id), &owner.identity()?)?;
        File::open(PRIVATE)?.sync_all()?;
    }
    let header = startup::metadata(partition)?;
    eligible(&header, owner)?;
    startup::validate_tpm(&header)?;
    let key = Secret::new(fs::read(&intent)?);
    ensure!(
        key.bytes().len() == 32,
        "Missing home enrollment credential"
    );
    paths::write_private(&devices::authority(root), key.bytes())?;
    File::open(root)?.sync_all()?;
    account::require_tpm(partition, &owner.id)?;
    ensure!(
        startup::required(&startup::metadata(partition)?)?,
        "Trusted startup is incomplete"
    );
    fs::remove_file(intent)?;
    File::open(root)?.sync_all()?;
    Ok(())
}
