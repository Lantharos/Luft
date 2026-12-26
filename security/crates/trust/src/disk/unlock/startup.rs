use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::Path;

use anyhow::{Context, Result, bail, ensure};

use super::{account, generations, keys, luks, seal};
use crate::disk::home::{self, MACHINE};
use crate::paths;
use crate::system::firmware::tpm;
use crate::system::host::command::Tool;
use crate::system::host::{blocks, uuid};
use crate::system::secrets::secret::Secret;

const VERIFIED: &str = "/run/trustd/trusted-startup";

fn exclusive(header: &luks::Header) -> Result<()> {
    let mut slots = header.slots_of(luks::RECOVERY);
    ensure!(slots.len() <= 1, "Unexpected startup recovery slots");
    let mut owners = std::collections::HashSet::new();
    for (_, token) in &header.tokens {
        if token.kind == account::TOKEN {
            if token.keyslots.is_empty() {
                continue;
            }
            ensure!(
                token.device == account::RECOVERY_FACTOR
                    && uuid::is_uuid(&token.account)
                    && owners.insert(&token.account)
                    && token.keyslots.len() == 1,
                "Unexpected account slot on a trusted volume"
            );
            slots.push(token.keyslots[0].parse()?);
        } else {
            ensure!(
                matches!(token.kind.as_str(), luks::TPM2 | luks::RECOVERY),
                "Unexpected startup token"
            );
        }
    }
    ensure!(!slots.is_empty(), "Missing personal recovery slot");
    slots.extend(header.slots_of(luks::TPM2));
    slots.sort_unstable();
    let mut active = header.keyslots.clone();
    active.sort_unstable();
    ensure!(
        active == slots && header.reencrypting.is_none(),
        "Trusted startup requires a new machine volume without password or device slots"
    );
    Ok(())
}

pub fn required(header: &luks::Header) -> Result<bool> {
    if !header.has(luks::TPM2) {
        return Ok(false);
    }
    exclusive(header)?;
    validate_tpm(header)?;
    Ok(true)
}

pub(crate) fn validate_tpm(header: &luks::Header) -> Result<()> {
    ensure!(header.has(luks::TPM2), "Missing trusted startup policy");
    for (_, token) in &header.tokens {
        if token.kind == luks::TPM2 {
            ensure!(
                token.keyslots.len() == 1
                    && !token.tpm2_pin
                    && token.tpm2_pcrs == [7]
                    && token.signed_pcrs == [11],
                "Expected Secure Boot and a signed startup policy"
            );
        }
    }
    Ok(())
}

pub fn metadata(device: &Path) -> Result<luks::Header> {
    luks::read(device, None, 0)?.context("Missing machine volume")
}

fn mapped(device: &Path, header: &luks::Header) -> Result<bool> {
    let mapped = Path::new("/dev/mapper").join(MACHINE);
    if !mapped.try_exists()? {
        return Ok(false);
    }
    let node = blocks::kernel_name(&mapped).context("Missing machine mapping")?;
    let source = blocks::kernel_name(device).context("Missing machine partition")?;
    let uuid = format!("CRYPT-LUKS2-{}-{MACHINE}", header.uuid.replace('-', ""));
    ensure!(
        blocks::dm_uuid(&node).as_ref() == Some(&uuid)
            && blocks::slaves(&node) == [source]
            && required(header)?,
        "Unexpected machine mapping"
    );
    Ok(true)
}

pub fn ready(device: &Path) -> Result<bool> {
    let header = metadata(device)?;
    mapped(device, &header)
}

pub fn verified(device: &Path) -> Result<bool> {
    let header = metadata(device)?;
    if !header.has(luks::TPM2) || !mapped(device, &header)? {
        return Ok(false);
    }
    let marker = Path::new(VERIFIED);
    let Ok(info) = marker.symlink_metadata() else {
        return Ok(false);
    };
    if !info.is_file() || info.uid() != 0 || info.mode() & 0o077 != 0 {
        return Ok(false);
    }
    Ok(fs::read_to_string(marker)
        .ok()
        .is_some_and(|uuid| uuid.trim() == header.uuid))
}

pub fn prepare(device: &Path) -> Result<()> {
    let header = metadata(device)?;
    if !required(&header)? || mapped(device, &header)? {
        return Ok(());
    }
    let opened = Tool::new("cryptsetup")
        .args(["open", "--type", "luks2"])
        .args(luks::open_flags(device))
        .args(["--token-only", "--token-type", luks::TPM2])
        .arg(device)
        .arg(MACHINE)
        .status();
    match opened {
        Ok(()) => {
            paths::ensure_private(paths::RUNTIME)?;
            paths::write_private(Path::new(VERIFIED), header.uuid.as_bytes())?;
        }
        Err(error) => {
            eprintln!("Personal recovery required at sign-in: {error:#}");
        }
    }
    Ok(())
}

pub(crate) fn require(device: &Path, access: &account::Access) -> Result<()> {
    exclusive(&metadata(device)?)?;
    enroll(device, access)?;
    ensure!(
        required(&metadata(device)?)?,
        "Missing trusted startup policy"
    );
    Ok(())
}

pub(crate) fn enroll(device: &Path, access: &account::Access) -> Result<()> {
    if let Some(reason) = keys::tpm_unavailable_reason() {
        bail!("{reason}");
    }
    let pcr = tpm::secure_boot_pcr().context("Missing Secure Boot measurement")?;
    if home::machine_mounted(device)? {
        seal::seal_to(device, access.key(), &Secret::default(), &pcr)?;
        return validate_tpm(&metadata(device)?);
    }
    let header = metadata(device)?;
    let generation = generations::checkable()?
        .pop_last()
        .context("Missing startup signing key")?;
    keys::enroll_tpm(
        device,
        access.key(),
        &Secret::default(),
        &pcr,
        &generations::public_key(generation),
        header.has(luks::TPM2),
    )?;
    validate_tpm(&metadata(device)?)
}
