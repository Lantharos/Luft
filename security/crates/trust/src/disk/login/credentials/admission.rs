use std::path::Path;

use anyhow::{Result, bail, ensure};
use luft_sign_in_wire::Admission;

use crate::disk::login::account::Account;
use crate::disk::login::partition::device_fast;
use crate::disk::login::requirements::policy;
use crate::disk::unlock::{
    account::{self, DiskKeys},
    keys, luks, startup,
};
use crate::errors::{NeedsKey, Unsupported, WrongKey};
use crate::system::secrets::secret::Secret;

impl Account {
    pub(in crate::disk::login) fn access(
        &self,
        partition: &Path,
        typed: &Secret,
    ) -> Result<account::Access> {
        let machine = personal(self, typed)?.machine;
        account::Access::personal(partition, &self.id, &machine)
    }

    pub(in crate::disk::login) fn admission(&self, recovery: Option<&Secret>) -> Result<Admission> {
        if let Some(typed) = recovery {
            return Ok(if self.access(&device_fast()?, typed).is_ok() {
                Admission::Ready
            } else {
                Admission::Denied
            });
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
