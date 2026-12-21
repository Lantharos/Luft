mod change;
mod credentials;
pub use change::{Authority, Reservation};
pub use credentials::{DiskKeys, SlotKey};

use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{keys, luks};
use crate::disk::layout;
use crate::system::host::command::Tool;
use crate::system::host::uuid;
use crate::system::secrets::secret::Secret;

pub const TOKEN: &str = "luft-account";
pub const ENROLLMENT: &str = "enrollment";

fn header(device: &Path, account: &str) -> Result<luks::Header> {
    ensure!(uuid::is_uuid(account), "Invalid account identifier");
    let header = luks::read(device, None, 0)?.context("Expected a LUKS2 volume")?;
    ensure!(
        header.reencrypting.is_none(),
        "Volume key change in progress"
    );
    Ok(header)
}

struct Enrollment {
    token: u32,
    slots: Vec<u32>,
}

impl Enrollment {
    fn read(header: &luks::Header, account: &str) -> Result<Self> {
        Self::for_factor(header, account, "")
    }

    fn for_factor(header: &luks::Header, account: &str, factor: &str) -> Result<Self> {
        let mut tokens = header.tokens.iter().filter(|(_, token)| {
            token.kind == TOKEN && token.account == account && token.device == factor
        });
        let (number, token) = tokens.next().context("Account is not enrolled")?;
        ensure!(
            tokens.next().is_none() && matches!(token.keyslots.len(), 1 | 2),
            "Ambiguous account enrollment"
        );
        let slots = token
            .keyslots
            .iter()
            .map(|key| key.parse())
            .collect::<Result<Vec<u32>, _>>()?;
        for slot in &slots {
            let owners = header
                .tokens
                .iter()
                .flat_map(|(_, token)| &token.keyslots)
                .filter(|key| key.parse::<u32>().ok() == Some(*slot))
                .count();
            ensure!(
                header.keyslots.contains(slot) && owners == 1,
                "Invalid account slot"
            );
        }
        Ok(Self {
            token: *number,
            slots,
        })
    }

    fn matching(&self, device: &Path, password: &Secret) -> Result<u32> {
        self.slots
            .iter()
            .copied()
            .find(|slot| keys::opens_slot(device, *slot, password))
            .context("Password does not unlock this account")
    }
}

fn slot(header: &luks::Header, account: &str) -> Result<u32> {
    let enrollment = Enrollment::read(header, account)?;
    ensure!(
        enrollment.slots.len() == 1,
        "Finish changing the account password first"
    );
    Ok(enrollment.slots[0])
}

fn set_slots(
    device: &Path,
    account: &str,
    factor: &str,
    slots: &[u32],
    replace: Option<u32>,
) -> Result<()> {
    let token = Secret::from(
        serde_json::json!({
            "type": TOKEN,
            "keyslots": slots.iter().map(u32::to_string).collect::<Vec<_>>(),
            "luft-account": account,
            "luft-device": factor
        })
        .to_string(),
    );
    let mut import = Tool::new("cryptsetup").args(["token", "import", "--json-file", "-"]);
    if let Some(number) = replace {
        import = import
            .args(["--token-replace", "--token-id"])
            .arg(number.to_string());
    }
    import.arg(device).input(&token).status()
}

fn checked_recovery(device: &Path, header: &luks::Header, typed: &Secret) -> Result<Secret> {
    let recovery = keys::recovery_key(typed)?;
    recovery_slot(device, header, &recovery)?;
    Ok(recovery)
}

pub(crate) fn check_password(password: &Secret) -> Result<()> {
    ensure!(
        password.bytes().len() < 512
            && !password.text().contains(['\n', '\r', '\0'])
            && password.text().chars().count() >= keys::SHORTEST_PASSPHRASE
            && !keys::is_recovery_key(password),
        "Choose a different account password"
    );
    Ok(())
}

pub fn verify_registration(
    device: &Path,
    account: &str,
    password: &SlotKey,
    recovery: &Secret,
) -> Result<String> {
    let header = header(device, account)?;
    let keyslot = slot(&header, account)?;
    ensure!(
        keys::opens_slot(device, keyslot, password),
        "Password does not open the registered account slot"
    );
    checked_recovery(device, &header, recovery)?;
    Ok(header.uuid)
}

pub fn enroll(device: &Path, account: &str, typed: &Secret, password: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    check_password(password)?;
    enroll_locked(
        device,
        account,
        typed,
        &DiskKeys::password(account, password)?.machine,
    )
}

pub(crate) fn enroll_locked(
    device: &Path,
    account: &str,
    typed: &Secret,
    password: &SlotKey,
) -> Result<()> {
    let before = header(device, account)?;
    ensure!(
        !before.has(luks::TPM2),
        "Account slots cannot share a TPM-gated volume"
    );
    ensure!(
        !before
            .tokens
            .iter()
            .any(|(_, token)| token.kind == TOKEN && token.account == account),
        "Account already enrolled"
    );
    let recovery = checked_recovery(device, &before, typed)?;
    let id = keys::add_derived(device, &recovery, password, &before, None)?;
    let added = set_slots(device, account, "", &[id], None);
    if let Err(error) = added {
        keys::remove_slot(device, &before, id)?;
        return Err(error);
    }
    let after = header(device, account)?;
    ensure!(
        slot(&after, account)? == id && keys::opens_slot(device, id, password),
        "Could not verify enrollment"
    );
    Ok(())
}

pub fn open(device: &Path, account: &str, mapping: &str, password: &Secret) -> Result<()> {
    unlock(
        device,
        account,
        mapping,
        "",
        &DiskKeys::password(account, password)?.machine,
    )
}

pub fn unlock(
    device: &Path,
    account: &str,
    mapping: &str,
    factor: &str,
    password: &Secret,
) -> Result<()> {
    let enrollment = Enrollment::for_factor(&header(device, account)?, account, factor)?;
    let id = match enrollment.slots.as_slice() {
        [single] => *single,
        _ => enrollment.matching(device, password)?,
    };
    open_slot(device, mapping, id, password)
}

fn open_slot(device: &Path, mapping: &str, id: u32, password: &Secret) -> Result<()> {
    Tool::new("cryptsetup")
        .args(["open", "--type", "luks2", "--key-file", "-", "--key-slot"])
        .arg(id.to_string())
        .arg("--")
        .arg(device)
        .arg(mapping)
        .input(password)
        .status()
}

pub(crate) fn verify_enrollment(device: &Path, account: &str, key: &SlotKey) -> Result<()> {
    Enrollment::for_factor(&header(device, account)?, account, ENROLLMENT)?
        .matching(device, key)?;
    Ok(())
}

pub(crate) fn verify_recovery(device: &Path, typed: &Secret) -> Result<u32> {
    let metadata = luks::read(device, None, 0)?.context("Missing machine volume")?;
    ensure!(
        metadata.reencrypting.is_none(),
        "Volume key change in progress"
    );
    recovery_slot(device, &metadata, &keys::recovery_key(typed)?)
}

fn recovery_slot(device: &Path, metadata: &luks::Header, key: &Secret) -> Result<u32> {
    metadata
        .slots_of(luks::RECOVERY)
        .into_iter()
        .find(|id| keys::opens_slot(device, *id, key))
        .context("Recovery key refused")
}

pub(crate) fn recover(device: &Path, mapping: &str, typed: &Secret) -> Result<()> {
    let slot = verify_recovery(device, typed)?;
    open_slot(device, mapping, slot, &keys::recovery_key(typed)?)
}

pub(crate) fn provision(
    device: &Path,
    account: &str,
    spare: u32,
    recovery: &Secret,
    password: &SlotKey,
) -> Result<()> {
    let before = header(device, account)?;
    if before
        .tokens
        .iter()
        .any(|(_, token)| token.kind == TOKEN && token.account == account)
    {
        ensure!(
            slot(&before, account)? == spare && keys::opens_slot(device, spare, password),
            "Different enrollment in progress"
        );
        return Ok(());
    }
    if before.keyslots.contains(&spare) {
        ensure!(
            before.passphrase_slots().contains(&spare) && keys::opens_slot(device, spare, password),
            "Reserved account slot unavailable"
        );
        return set_slots(device, account, "", &[spare], None);
    }
    ensure!(before.free_slot()? == spare, "Machine slots changed");
    enroll_locked(device, account, recovery, password)
}

pub fn attach(
    device: &Path,
    account: &str,
    factor: &str,
    authority: &Secret,
    key: &SlotKey,
) -> Result<()> {
    let before = header(device, account)?;
    ensure!(
        !factor.is_empty() && key.bytes().len() == 32,
        "Invalid device key"
    );
    if before
        .tokens
        .iter()
        .any(|(_, token)| token.kind == TOKEN && token.account == account && token.device == factor)
    {
        Enrollment::for_factor(&before, account, factor)?.matching(device, key)?;
        return Ok(());
    }
    if factor == ENROLLMENT
        && let Some(id) = orphan(device, &before, key)
    {
        return set_slots(device, account, factor, &[id], None);
    }
    ensure!(
        before.keyslots.len() < 31,
        "Keep a keyslot free for password changes"
    );
    let source = if factor == ENROLLMENT { "" } else { ENROLLMENT };
    let owner = Enrollment::for_factor(&before, account, source)?;
    let [current] = owner.slots.as_slice() else {
        anyhow::bail!("Finish changing the password before enrollment");
    };
    let added = keys::add_derived(device, authority, key, &before, Some(*current))?;
    let verify = || -> Result<()> {
        ensure!(
            keys::opens_slot(device, added, key),
            "Could not verify device key"
        );
        set_slots(device, account, factor, &[added], None)?;
        let tagged = Enrollment::for_factor(&header(device, account)?, account, factor)?;
        ensure!(tagged.slots == [added], "Unexpected device slot");
        Ok(())
    };
    if let Err(error) = verify() {
        keys::remove_slot(device, &header(device, account)?, added)?;
        return Err(error);
    }
    Ok(())
}

fn orphan(device: &Path, metadata: &luks::Header, key: &Secret) -> Option<u32> {
    metadata
        .passphrase_slots()
        .into_iter()
        .find(|id| keys::opens_slot(device, *id, key))
}

pub fn cancel(device: &Path, account: &str, factor: &str, key: &Secret) -> Result<()> {
    let before = header(device, account)?;
    if let Some(id) = orphan(device, &before, key) {
        keys::kill_slot(device, id)?;
    }
    detach(device, account, factor)
}

pub fn detach(device: &Path, account: &str, factor: &str) -> Result<()> {
    let before = header(device, account)?;
    slot(&before, account)?;
    ensure!(!factor.is_empty(), "Expected an authenticator");
    remove_factor(device, account, factor, &before)
}

fn remove_factor(device: &Path, account: &str, factor: &str, before: &luks::Header) -> Result<()> {
    let Some((number, token)) = before.tokens.iter().find(|(_, token)| {
        token.kind == TOKEN && token.account == account && token.device == factor
    }) else {
        return Ok(());
    };
    if token.keyslots.is_empty() {
        return Tool::new("cryptsetup")
            .args(["token", "remove", "--token-id"])
            .arg(number.to_string())
            .arg(device)
            .status();
    }
    let enrollment = Enrollment::for_factor(before, account, factor)?;
    let [id] = enrollment.slots.as_slice() else {
        anyhow::bail!("Finish changing the account credentials first");
    };
    keys::remove_slot(device, before, *id)
}

pub fn revoke(device: &Path, account: &str, typed: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let header = header(device, account)?;
    slot(&header, account)?;
    checked_recovery(device, &header, typed)?;
    retire(device, account)
}

pub(crate) fn retire(device: &Path, account: &str) -> Result<()> {
    let before = header(device, account)?;
    for (_, token) in &before.tokens {
        if token.kind == TOKEN && token.account == account && !token.device.is_empty() {
            detach(device, account, &token.device)?;
        }
    }
    remove_factor(device, account, "", &header(device, account)?)?;
    ensure!(
        !header(device, account)?
            .tokens
            .iter()
            .any(|(_, token)| token.kind == TOKEN && token.account == account),
        "Account still has machine credentials"
    );
    Ok(())
}
