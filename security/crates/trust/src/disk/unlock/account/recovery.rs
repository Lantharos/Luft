use std::path::Path;

use anyhow::{Result, ensure};

use super::{ENROLLMENT, Enrollment, SlotKey, header, keys, luks, orphan, set_slots, slot};
use crate::system::secrets::secret::Secret;

pub(crate) fn replace_authority(
    device: &Path,
    account: &str,
    password: &SlotKey,
    key: &SlotKey,
) -> Result<()> {
    let before = header(device, account)?;
    let current = Enrollment::for_factor(&before, account, ENROLLMENT)?;
    let keep = if let Ok(id) = current.matching(device, key) {
        id
    } else {
        let [old] = current.slots.as_slice() else {
            anyhow::bail!("Another recovery change is pending");
        };
        let added = match orphan(device, &before, key) {
            Some(id) => id,
            None => keys::add_derived(
                device,
                password,
                key,
                &before,
                Some(slot(&before, account)?),
            )?,
        };
        ensure!(
            keys::opens_slot(device, added, key),
            "Could not verify new recovery key"
        );
        set_slots(
            device,
            account,
            ENROLLMENT,
            &[*old, added],
            Some(current.token),
        )?;
        added
    };
    let staged = Enrollment::for_factor(&header(device, account)?, account, ENROLLMENT)?;
    ensure!(
        staged.matching(device, key)? == keep,
        "Unexpected recovery key"
    );
    for id in staged.slots {
        if id != keep {
            keys::kill_slot(device, id)?;
        }
    }
    ensure!(
        Enrollment::for_factor(&header(device, account)?, account, ENROLLMENT)?.slots == [keep],
        "Recovery change unfinished"
    );
    Ok(())
}

pub(crate) fn replace_phrase(
    device: &Path,
    account: &str,
    password: &SlotKey,
    phrase: &Secret,
) -> Result<()> {
    let before = header(device, account)?;
    let keep = if let Ok(id) = super::recovery_slot(device, &before, phrase) {
        id
    } else {
        let added = match orphan(device, &before, phrase) {
            Some(id) => id,
            None => keys::add_keyslot(device, password, phrase, &before)?,
        };
        ensure!(
            keys::opens_slot(device, added, phrase),
            "Could not verify new recovery key"
        );
        keys::add_recovery_token(device, added)?;
        added
    };
    let staged = header(device, account)?;
    ensure!(
        super::recovery_slot(device, &staged, phrase)? == keep,
        "Unexpected recovery key"
    );
    for id in staged.slots_of(luks::RECOVERY) {
        if id != keep {
            keys::remove_slot(device, &staged, id)?;
        }
    }
    Ok(())
}
