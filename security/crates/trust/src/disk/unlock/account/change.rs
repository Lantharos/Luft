use std::path::{Path, PathBuf};

use anyhow::{Result, ensure};

use super::{Enrollment, SlotKey, header, keys, luks, recovery_slot, set_slots, slot};
use crate::system::secrets::secret::Secret;

#[derive(Clone, Copy)]
pub enum Authority<'a> {
    Password(&'a Secret),
    PersonalRecovery(&'a SlotKey),
    Recovery(&'a Secret),
}

impl<'a> Authority<'a> {
    pub(super) fn source(
        self,
        device: &Path,
        metadata: &luks::Header,
        account: &str,
    ) -> Result<(&'a Secret, u32)> {
        match self {
            Self::Recovery(key) => Ok((key, recovery_slot(device, metadata, key)?)),
            Self::PersonalRecovery(key) => Ok((
                key,
                Enrollment::for_factor(metadata, account, super::RECOVERY_FACTOR)?
                    .matching(device, key)?,
            )),
            Self::Password(key) => Ok((
                key,
                Enrollment::read(metadata, account)?.matching(device, key)?,
            )),
        }
    }
}

#[derive(serde::Serialize, serde::Deserialize)]
pub struct Reservation {
    volume: String,
    token: u32,
    old: u32,
    spare: u32,
}

impl Reservation {
    pub fn plan(device: &Path, account: &str) -> Result<Self> {
        let before = header(device, account)?;
        let enrollment = Enrollment::read(&before, account)?;
        let [old] = enrollment.slots.as_slice() else {
            anyhow::bail!("A password change is unfinished");
        };
        Ok(Self {
            spare: before.free_slot()?,
            old: *old,
            token: enrollment.token,
            volume: before.uuid,
        })
    }

    fn check(&self, metadata: &luks::Header, account: &str) -> Result<Enrollment> {
        let enrollment = Enrollment::read(metadata, account)?;
        ensure!(
            metadata.uuid == self.volume
                && enrollment.token == self.token
                && enrollment
                    .slots
                    .iter()
                    .all(|id| *id == self.old || *id == self.spare),
            "Storage changed during password update"
        );
        Ok(enrollment)
    }

    pub fn reconcile(&self, device: &Path, account: &str, authority: Authority<'_>) -> Result<()> {
        let metadata = header(device, account)?;
        let enrollment = self.check(&metadata, account)?;
        let keep = match authority {
            Authority::Password(authenticated) => enrollment.matching(device, authenticated)?,
            Authority::PersonalRecovery(_) | Authority::Recovery(_) => {
                authority.source(device, &metadata, account)?;
                if enrollment.slots.contains(&self.old) {
                    self.old
                } else {
                    self.spare
                }
            }
        };
        let discard = if self.old == keep {
            self.spare
        } else {
            self.old
        };
        if metadata.keyslots.contains(&discard) {
            ensure!(
                enrollment.slots.contains(&discard)
                    || (discard == self.spare && metadata.passphrase_slots().contains(&discard)),
                "Another token owns the reserved slot"
            );
            keys::kill_slot(device, discard)?;
        }
        Ok(())
    }

    pub fn stage(
        &self,
        device: &Path,
        account: &str,
        authority: Authority<'_>,
        new: &SlotKey,
    ) -> Result<Change> {
        let before = header(device, account)?;
        let enrollment = self.check(&before, account)?;
        ensure!(
            before.free_slot()? == self.spare,
            "Reserved slot unavailable"
        );
        let old = slot(&before, account)?;
        if let Authority::Password(current) = authority {
            ensure!(
                new.bytes() != current.bytes(),
                "Choose a different password"
            );
        }
        let (key, source) = authority.source(device, &before, account)?;
        let added = keys::add_derived(device, key, new, &before, Some(source))?;
        let verify = || -> Result<()> {
            ensure!(
                keys::opens_slot(device, added, new),
                "Could not verify new password"
            );
            set_slots(device, account, "", &[old, added], Some(enrollment.token))?;
            let updated = Enrollment::read(&header(device, account)?, account)?;
            ensure!(
                updated.slots.contains(&added) && updated.slots.contains(&old),
                "Could not stage new password"
            );
            Ok(())
        };
        if let Err(error) = verify() {
            keys::kill_slot(device, added)?;
            return Err(error);
        }
        Ok(Change {
            device: device.to_owned(),
            account: account.to_owned(),
            old,
            new: added,
        })
    }
}

pub struct Change {
    device: PathBuf,
    account: String,
    old: u32,
    new: u32,
}

impl Change {
    pub fn finish(self, changed: bool) -> Result<()> {
        let (keep, discard) = if changed {
            (self.new, self.old)
        } else {
            (self.old, self.new)
        };
        keys::kill_slot(&self.device, discard)?;
        ensure!(
            slot(&header(&self.device, &self.account)?, &self.account)? == keep,
            "Unexpected account slot after password change"
        );
        Ok(())
    }
}
