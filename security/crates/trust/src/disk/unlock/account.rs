use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{keys, luks};
use crate::disk::layout;
use crate::system::host::command::Tool;
use crate::system::host::uuid;
use crate::system::secrets::secret::Secret;

pub const TOKEN: &str = "luft-account";

fn header(device: &Path, account: &str) -> Result<luks::Header> {
    ensure!(uuid::is_uuid(account), "Invalid account identifier");
    let header = luks::read(device, None, 0)?.context("Expected a LUKS2 volume")?;
    ensure!(
        header.reencrypting.is_none(),
        "Volume key change in progress"
    );
    Ok(header)
}

fn slot(header: &luks::Header, account: &str) -> Result<u32> {
    let mut tokens = header
        .tokens
        .iter()
        .map(|(_, token)| token)
        .filter(|token| token.kind == TOKEN && token.account == account);
    let token = tokens.next().context("Account is not enrolled")?;
    ensure!(
        tokens.next().is_none() && token.keyslots.len() == 1,
        "Ambiguous account enrollment"
    );
    let slot = token.keyslots[0].parse()?;
    let mut owners = header.tokens.iter().filter(|(_, token)| {
        token
            .keyslots
            .iter()
            .any(|key| key.parse::<u32>().ok() == Some(slot))
    });
    ensure!(
        header.keyslots.contains(&slot) && owners.nth(1).is_none(),
        "Invalid account slot"
    );
    Ok(slot)
}

fn checked_recovery(device: &Path, header: &luks::Header, typed: &Secret) -> Result<Secret> {
    let recovery = keys::recovery_key(typed)?;
    ensure!(
        header
            .slots_of(luks::RECOVERY)
            .into_iter()
            .any(|id| keys::opens_slot(device, id, &recovery)),
        "Recovery key refused"
    );
    Ok(recovery)
}

pub fn enroll(device: &Path, account: &str, typed: &Secret, password: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let before = header(device, account)?;
    ensure!(
        !before
            .tokens
            .iter()
            .any(|(_, token)| token.kind == TOKEN && token.account == account),
        "Account already enrolled"
    );
    ensure!(
        password.text().chars().count() >= keys::SHORTEST_PASSPHRASE
            && !keys::is_recovery_key(password),
        "Choose a different account password"
    );
    let recovery = checked_recovery(device, &before, typed)?;
    let id = keys::add_keyslot(device, &recovery, password, &before)?;
    let token = Secret::from(
        serde_json::json!({
            "type": TOKEN, "keyslots": [id.to_string()], "luft-account": account
        })
        .to_string(),
    );
    let added = Tool::new("cryptsetup")
        .args(["token", "import", "--json-file", "-"])
        .arg(device)
        .input(&token)
        .status();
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
    let id = slot(&header(device, account)?, account)?;
    Tool::new("cryptsetup")
        .args(["open", "--type", "luks2", "--key-file", "-", "--key-slot"])
        .arg(id.to_string())
        .arg("--")
        .arg(device)
        .arg(mapping)
        .input(password)
        .status()
}

pub fn revoke(device: &Path, account: &str, typed: &Secret) -> Result<()> {
    let _lock = layout::claim()?;
    let header = header(device, account)?;
    let id = slot(&header, account)?;
    checked_recovery(device, &header, typed)?;
    keys::remove_slot(device, &header, id)
}
