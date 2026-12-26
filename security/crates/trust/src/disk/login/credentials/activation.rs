use std::fs::{self, File};
use std::path::{Path, PathBuf};

use anyhow::{Result, bail, ensure};
use luft_sign_in_wire::Admission;

use crate::disk::login::account::{Account, DIRECTORY, PRIVATE};
use crate::disk::login::partition::device_fast;
use crate::disk::login::people::registration;
use crate::disk::login::requirements::policy;
use crate::disk::unlock::{
    account::{self, DiskKeys},
    keys, luks, startup,
};
use crate::errors::{NeedsKey, Unsupported, WrongKey};
use crate::paths;
use crate::system::secrets::secret::Secret;

impl Account {
    fn activation(&self, directory: &str) -> PathBuf {
        Path::new(directory).join(format!("{}.activation", self.id))
    }

    pub(in crate::disk::login) fn queue(&self) -> Result<()> {
        ensure!(
            !self.trusted_startup,
            "Finish importing accounts before enabling trusted startup"
        );
        registration::directory(Path::new(DIRECTORY))?;
        for dir in [PRIVATE, DIRECTORY] {
            paths::write_private(&self.activation(dir), &serde_json::to_vec(self)?)?;
            File::open(dir)?.sync_all()?;
        }
        Ok(())
    }

    pub(in crate::disk::login) fn pending(&self, directory: &str) -> Result<bool> {
        let path = self.activation(directory);
        if !path.try_exists()? {
            return Ok(false);
        }
        let record: Self = serde_json::from_slice(&fs::read(path)?)?;
        ensure!(record == *self, "Unexpected pending account");
        Ok(true)
    }

    pub(in crate::disk::login) fn complete_activation(&self) -> Result<()> {
        for dir in [DIRECTORY, PRIVATE] {
            if self.pending(dir)? {
                fs::remove_file(self.activation(dir))?;
                File::open(dir)?.sync_all()?;
            }
        }
        Ok(())
    }

    pub(in crate::disk::login) fn access(
        &self,
        partition: &Path,
        typed: &Secret,
    ) -> Result<account::Access> {
        let machine = personal(self, typed)?.machine;
        account::Access::personal(partition, &self.id, &machine)
    }

    pub(in crate::disk::login) fn admission(&self, recovery: Option<&Secret>) -> Result<Admission> {
        let pending = self.pending(DIRECTORY)?;
        ensure!(
            !pending || !self.trusted_startup,
            "Unexpected pending account policy"
        );
        if let Some(typed) = recovery {
            return Ok(if self.access(&device_fast()?, typed).is_ok() {
                Admission::Ready
            } else {
                Admission::Denied
            });
        }
        if pending {
            return Ok(Admission::Activate);
        }
        let partition = device_fast()?;
        let header = startup::metadata(&partition)?;
        if self.trusted_startup || header.has(luks::TPM2) {
            if !startup::verified(&partition)? {
                return Ok(Admission::Machine);
            }
        } else {
            let policy = luft_policy::Policy::load().encryption;
            if policy.trusted_startup_required
                || (policy.needs_recovery() && !policy::has_slot(&header, &self.id))
            {
                return Ok(Admission::Managed);
            }
        }
        Ok(Admission::Ready)
    }
}

pub(in crate::disk::login) fn personal(account: &Account, typed: &Secret) -> Result<DiskKeys> {
    let seed = DiskKeys::recovery_seed(&account.id, &keys::recovery_key(typed)?);
    DiskKeys::from_seed(&account.id, &seed, account::RECOVERY_FACTOR)
}

/// The key of the machine volume's slot that a password or recovery key opens, whoever it
/// belongs to.
pub(in crate::disk) fn volume_key(partition: &Path, typed: &Secret) -> Result<Secret> {
    ensure!(!typed.is_empty(), NeedsKey);
    let recovery = keys::is_recovery_key(typed);
    if !recovery && startup::metadata(partition)?.has(luks::TPM2) {
        bail!(Unsupported(
            "Enter your recovery key. With trusted startup, passwords don't open the storage."
                .to_owned()
        ));
    }
    for account in policy::accounts()? {
        let access = if recovery {
            account.access(partition, typed).ok()
        } else {
            let machine = DiskKeys::password(&account.id, typed)?.machine;
            account::Access::password(partition, &account.id, &machine)?
        };
        if let Some(access) = access {
            return Ok(access.key().clone());
        }
    }
    bail!(WrongKey)
}
