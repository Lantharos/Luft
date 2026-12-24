use std::path::Path;

use anyhow::{Result, ensure};

use super::{Authority, Enrollment, SlotKey, header, keys, luks, orphan, set_slots, slot};
use crate::system::secrets::secret::Secret;

pub(crate) fn replace_factor(
    device: &Path,
    account: &str,
    factor: &str,
    authority: Authority<'_>,
    key: &SlotKey,
) -> Result<()> {
    let before = header(device, account)?;
    if factor == super::RECOVERY_FACTOR
        && !before
            .tokens
            .iter()
            .any(|(_, t)| t.account == account && t.device == factor)
    {
        let Authority::Password(password) = authority else {
            anyhow::bail!("Missing trusted recovery slot")
        };
        return super::attach(device, account, factor, password, key);
    }
    let current = Enrollment::for_factor(&before, account, factor)?;
    let keep = if let Ok(id) = current.matching(device, key) {
        id
    } else {
        let [old] = current.slots.as_slice() else {
            anyhow::bail!("Another credential change is pending");
        };
        let added = match orphan(device, &before, key) {
            Some(id) => id,
            None => {
                let (unlock, source) = authority.source(device, &before, account)?;
                keys::add_derived(device, unlock, key, &before, Some(source))?
            }
        };
        ensure!(
            keys::opens_slot(device, added, key),
            "Could not verify new credential"
        );
        set_slots(device, account, factor, &[*old, added], Some(current.token))?;
        added
    };
    let staged = Enrollment::for_factor(&header(device, account)?, account, factor)?;
    ensure!(
        staged.matching(device, key)? == keep,
        "Unexpected credential"
    );
    for id in staged.slots {
        if id != keep {
            keys::kill_slot(device, id)?;
        }
    }
    ensure!(
        Enrollment::for_factor(&header(device, account)?, account, factor)?.slots == [keep],
        "Credential change unfinished"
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
            None => keys::add_keyslot_from(
                device,
                password,
                phrase,
                &before,
                Some(slot(&before, account)?),
            )?,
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
