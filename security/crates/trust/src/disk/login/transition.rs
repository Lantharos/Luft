use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{DIRECTORY, device, layout, startup};
use crate::disk::unlock::{account, keys, luks};
use crate::system::host::{blocks, command::Tool};
use crate::system::secrets::secret::Secret;

fn verify_source(header: &luks::Header) -> Result<()> {
    let recovery = header.slots_of(luks::RECOVERY);
    let rotating = header.reencrypting == Some(luks::Direction::NewKey);
    ensure!(
        header
            .tokens
            .iter()
            .all(|(_, token)| matches!(token.kind.as_str(), luks::TPM2 | luks::RECOVERY))
            && (recovery.len() == 1 || (rotating && recovery.len() == 2))
            && header.passphrase_slots().len() <= 1,
        "Unexpected startup credentials ({} recovery slots, {} unassigned)",
        recovery.len(),
        header.passphrase_slots().len()
    );
    Ok(())
}

pub fn rotate(uuid: &str, resume: bool, typed: &Secret) -> Result<()> {
    ensure!(
        Path::new("/etc/initrd-release").try_exists()? && !Path::new(DIRECTORY).try_exists()?,
        "Only available during offline conversion"
    );
    let _lock = layout::claim()?;
    let device = device()?;
    let name = blocks::kernel_name(&device).context("Missing machine partition")?;
    ensure!(
        blocks::holders(&name).is_empty(),
        "Machine partition in use"
    );
    let header = startup::metadata(&device)?;
    ensure!(header.uuid == uuid, "Different machine partition");
    verify_source(&header)?;
    let key = keys::recovery_key(typed)?;
    let mut command =
        Tool::new("cryptsetup").args(["reencrypt", "--batch-mode", "--key-file", "-"]);
    if !resume {
        let slot = account::verify_recovery(&device, &key)?;
        ensure!(
            header.has(luks::TPM2) || !header.passphrase_slots().is_empty(),
            "No startup credentials to retire"
        );
        command
            .args([
                "--init-only",
                "--resilience",
                "journal",
                "--pbkdf",
                "argon2id",
                "--key-slot",
            ])
            .arg(slot.to_string())
            .args(luks::CIPHER)
            .arg(&device)
            .input(&key)
            .unhurried()
            .status()?;
        ensure!(
            startup::metadata(&device)?.reencrypting == Some(luks::Direction::NewKey),
            "Machine key change did not start"
        );
        return Ok(());
    }
    if let Some(direction) = header.reencrypting {
        ensure!(
            direction == luks::Direction::NewKey,
            "Unexpected encryption operation"
        );
        command = command.arg("--resume-only");
        command.arg(&device).input(&key).unhurried().status()?;
    }
    let finished = startup::metadata(&device)?;
    let slot = account::verify_recovery(&device, &key)?;
    ensure!(
        finished.uuid == uuid && finished.keyslots == [slot],
        "Unexpected machine keyslots"
    );
    if finished.has(luks::TPM2) {
        ensure!(
            finished.slots_of(luks::TPM2).is_empty(),
            "Unexpected TPM slot"
        );
        keys::remove_tokens(&device, &finished, luks::TPM2)?;
    }
    Ok(())
}
