use std::path::Path;

use anyhow::{Result, ensure};

use super::{
    Enrollment, RECOVERY_FACTOR, SlotKey, header, keys, luks, open_slot, set_slots, verify_recovery,
};
use crate::system::secrets::secret::Secret;

pub(crate) struct Access {
    key: Secret,
    slot: u32,
}

impl Access {
    pub fn initial(device: &Path, phrase: &Secret) -> Result<Self> {
        let key = keys::recovery_key(phrase)?;
        let slot = verify_recovery(device, &key)?;
        Ok(Self { key, slot })
    }

    pub(crate) fn password(device: &Path, account: &str, key: &SlotKey) -> Result<Option<Self>> {
        let before = header(device, account)?;
        ensure!(!before.has(luks::TPM2), "Trusted startup required");
        let enrollment = Enrollment::read(&before, account)?;
        Ok(enrollment.matching(device, key).ok().map(|slot| Self {
            key: Secret::clone(key),
            slot,
        }))
    }

    pub fn personal(device: &Path, account: &str, key: &SlotKey) -> Result<Self> {
        let enrollment =
            Enrollment::for_factor(&header(device, account)?, account, RECOVERY_FACTOR)?;
        let slot = enrollment.matching(device, key)?;
        Ok(Self {
            key: Secret::clone(key),
            slot,
        })
    }

    pub fn open(&self, device: &Path, mapping: &str) -> Result<()> {
        open_slot(device, mapping, self.slot, &self.key)
    }

    pub fn key(&self) -> &Secret {
        &self.key
    }

    pub fn provision(
        &self,
        device: &Path,
        account: &str,
        spare: u32,
        factor: &str,
        key: &SlotKey,
    ) -> Result<()> {
        let before = header(device, account)?;
        ensure!(
            factor == RECOVERY_FACTOR || (factor.is_empty() && !before.has(luks::TPM2)),
            "Trusted startup only accepts personal recovery slots"
        );
        if before.tokens.iter().any(|(_, token)| {
            token.kind == super::TOKEN && token.account == account && token.device == factor
        }) {
            let existing = Enrollment::for_factor(&before, account, factor)?;
            ensure!(
                existing.slots == [spare] && keys::opens_slot(device, spare, key),
                "Different enrollment in progress"
            );
            return Ok(());
        }
        if before.keyslots.contains(&spare) {
            ensure!(
                before.passphrase_slots().contains(&spare) && keys::opens_slot(device, spare, key),
                "Reserved account slot unavailable"
            );
        } else {
            ensure!(before.free_slot()? == spare, "Machine slots changed");
            keys::add_derived(device, &self.key, key, &before, Some(self.slot))?;
            ensure!(
                keys::opens_slot(device, spare, key),
                "Could not verify account slot"
            );
        }
        set_slots(device, account, factor, &[spare], None)
    }
}
