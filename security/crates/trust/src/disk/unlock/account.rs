mod access;
mod change;
mod credentials;
pub(crate) mod recovery;
pub(crate) use access::Access;
pub use change::{Authority, Reservation};
pub use credentials::{DiskKeys, SlotKey};

use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{keys, luks};
use crate::system::host::command::Tool;
use crate::system::host::uuid;
use crate::system::secrets::secret::Secret;

pub const TOKEN: &str = "luft-account";
pub const ENROLLMENT: &str = "enrollment";
pub const RECOVERY_FACTOR: &str = "recovery";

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
    recovery: Option<&Secret>,
) -> Result<String> {
    let header = verify_password(device, account, password)?;
    if let Some(phrase) = recovery {
        checked_recovery(device, &header, phrase)?;
    } else {
        ensure!(
            !header.has(luks::RECOVERY),
            "Unexpected personal recovery slot"
        );
    }
    Ok(header.uuid)
}

pub(crate) fn verify_password(
    device: &Path,
    account: &str,
    password: &SlotKey,
) -> Result<luks::Header> {
    let header = header(device, account)?;
    let keyslot = slot(&header, account)?;
    ensure!(
        keys::opens_slot(device, keyslot, password),
        "Password does not open the registered account slot"
    );
    Ok(header)
}

pub(crate) fn initialize(device: &Path, account: &str, key: &SlotKey) -> Result<()> {
    Tool::new("cryptsetup")
        .args([
            "luksFormat",
            "--batch-mode",
            "--type",
            "luks2",
            "--key-file",
            "-",
        ])
        .args(luks::CIPHER)
        .args([
            "--pbkdf",
            "pbkdf2",
            "--hash",
            "sha256",
            "--pbkdf-force-iterations",
            "1000",
        ])
        .arg(device)
        .input(key)
        .status()?;
    set_slots(device, account, "", &[0], None)?;
    verify_password(device, account, key)?;
    Ok(())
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
    let mut last = None;
    for id in enrollment.slots {
        match open_slot(device, mapping, id, password) {
            Ok(()) => return Ok(()),
            Err(error) => last = Some(error),
        }
    }
    Err(last.unwrap_or_else(|| anyhow::anyhow!("Password does not unlock this account")))
}

fn open_slot(device: &Path, mapping: &str, id: u32, password: &Secret) -> Result<()> {
    Tool::new("cryptsetup")
        .args(["open", "--type", "luks2"])
        .args(luks::open_flags(device))
        .args(["--key-file", "-", "--key-slot"])
        .arg(id.to_string())
        .arg("--")
        .arg(device)
        .arg(mapping)
        .input(password)
        .status()
}

pub(crate) fn verify_credential(
    device: &Path,
    account: &str,
    factor: &str,
    password: &Secret,
) -> Result<()> {
    Enrollment::for_factor(&header(device, account)?, account, factor)?
        .matching(device, password)
        .map(|_| ())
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
    let metadata = luks::read(device, None, 0)?.context("Missing machine volume")?;
    ensure!(
        metadata.reencrypting.is_none(),
        "Volume key change in progress"
    );
    let key = keys::recovery_key(typed)?;
    let mut last = None;
    for slot in metadata.slots_of(luks::RECOVERY) {
        match open_slot(device, mapping, slot, &key) {
            Ok(()) => return Ok(()),
            Err(error) => last = Some(error),
        }
    }
    Err(last.unwrap_or_else(|| anyhow::anyhow!("Recovery key refused")))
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
    if matches!(factor, ENROLLMENT | RECOVERY_FACTOR)
        && let Some(id) = orphan(device, &before, key)
    {
        return set_slots(device, account, factor, &[id], None);
    }
    ensure!(
        before.keyslots.len() < 31,
        "Keep a keyslot free for password changes"
    );
    let source = if matches!(factor, ENROLLMENT | RECOVERY_FACTOR) {
        ""
    } else {
        ENROLLMENT
    };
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

/// Removes the slots of every security key, smart card and fingerprint of an account.
pub(crate) fn forget_devices(device: &Path, account: &str) -> Result<()> {
    let own = ["", ENROLLMENT, RECOVERY_FACTOR];
    for (_, token) in &header(device, account)?.tokens {
        if token.kind == TOKEN && token.account == account && !own.contains(&token.device.as_str())
        {
            detach(device, account, &token.device)?;
        }
    }
    Ok(())
}

pub(crate) fn require_tpm(device: &Path, account: &str) -> Result<()> {
    let before = header(device, account)?;
    for (_, token) in &before.tokens {
        if token.kind == TOKEN && token.account == account && token.device != RECOVERY_FACTOR {
            remove_factor(device, account, &token.device, &before)?;
        }
    }
    Ok(())
}

pub(crate) fn retire(device: &Path, account: &str) -> Result<()> {
    let before = header(device, account)?;
    for (number, token) in &before.tokens {
        if token.kind != TOKEN || token.account != account {
            continue;
        }
        for slot in &token.keyslots {
            let id: u32 = slot.parse()?;
            if before.keyslots.contains(&id) {
                keys::kill_slot(device, id)?;
            }
        }
        Tool::new("cryptsetup")
            .args(["token", "remove", "--token-id"])
            .arg(number.to_string())
            .arg(device)
            .status()?;
    }
    ensure!(
        !header(device, account)?
            .tokens
            .iter()
            .any(|(_, token)| token.kind == TOKEN && token.account == account),
        "Account still has machine credentials"
    );
    Ok(())
}
