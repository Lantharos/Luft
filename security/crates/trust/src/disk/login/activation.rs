use std::fs::{self, File};
use std::path::{Path, PathBuf};

use anyhow::{Result, ensure};
use luft_sign_in_wire::Admission;

use super::{Account, DIRECTORY, PRIVATE, device, registration, startup};
use crate::disk::unlock::{
    account::{self, DiskKeys},
    keys,
};
use crate::paths;
use crate::system::secrets::secret::Secret;

impl Account {
    fn activation(&self, directory: &str) -> PathBuf {
        Path::new(directory).join(format!("{}.activation", self.id))
    }

    pub(super) fn queue(&self) -> Result<()> {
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

    pub(super) fn pending(&self, directory: &str) -> Result<bool> {
        let path = self.activation(directory);
        if !path.try_exists()? {
            return Ok(false);
        }
        let record: Self = serde_json::from_slice(&fs::read(path)?)?;
        ensure!(record == *self, "Unexpected pending account");
        Ok(true)
    }

    pub(super) fn complete_activation(&self) -> Result<()> {
        for dir in [DIRECTORY, PRIVATE] {
            if self.pending(dir)? {
                fs::remove_file(self.activation(dir))?;
                File::open(dir)?.sync_all()?;
            }
        }
        Ok(())
    }

    pub(super) fn admission(&self, recovery: Option<&Secret>) -> Result<Admission> {
        if self.pending(DIRECTORY)? {
            ensure!(!self.trusted_startup, "Unexpected pending account policy");
            let Some(typed) = recovery else {
                return Ok(Admission::Activate);
            };
            let partition = device()?;
            let valid = personal(self, typed).is_ok_and(|keys| {
                account::verify_enrollment(&partition, &self.id, &keys.machine).is_ok()
            });
            return Ok(if valid {
                Admission::Ready
            } else {
                Admission::Denied
            });
        }
        if !self.trusted_startup {
            return Ok(Admission::Ready);
        }
        let partition = device()?;
        Ok(match recovery {
            Some(key) if account::verify_recovery(&partition, key).is_ok() => Admission::Ready,
            Some(_) => Admission::Denied,
            None if startup::ready(&partition)? => Admission::Ready,
            None => Admission::Machine,
        })
    }
}

pub(super) fn personal(account: &Account, typed: &Secret) -> Result<DiskKeys> {
    let seed = DiskKeys::recovery_seed(&account.id, &keys::recovery_key(typed)?);
    DiskKeys::from_seed(&account.id, &seed, account::ENROLLMENT)
}
