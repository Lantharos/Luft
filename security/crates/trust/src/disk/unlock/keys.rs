use std::path::Path;

use anyhow::{Result, bail, ensure};
use luft_recovery_key::Reading;

use super::generations;
use super::luks::{self, Header};
use crate::errors::{MistypedKey, Unsupported, WrongKey};
use crate::keys as signing;
use crate::system::firmware::efi::{self, SecureBoot};
use crate::system::firmware::tpm::{self, Tpm};
use crate::system::host::command::Tool;
use crate::system::secrets::scratch::Scratch;
use crate::system::secrets::secret::Secret;

pub const SHORTEST_PASSPHRASE: usize = 8;

pub fn generate_recovery_key() -> Result<Secret> {
    Ok(Secret::new(luft_recovery_key::generate()?))
}

pub fn normalize(typed: &Secret) -> Result<Secret> {
    match luft_recovery_key::read(typed.bytes()) {
        Reading::Key(key) => Ok(Secret::new(key)),
        Reading::Mistyped => Err(MistypedKey.into()),
        Reading::NotAKey => Ok(typed.clone()),
    }
}

pub fn recovery_key(typed: &Secret) -> Result<Secret> {
    match luft_recovery_key::read(typed.bytes()) {
        Reading::Key(key) => Ok(Secret::new(key)),
        Reading::Mistyped => Err(MistypedKey.into()),
        Reading::NotAKey => bail!(Unsupported(
            "That isn't a recovery key made by this computer.".to_owned()
        )),
    }
}

pub fn is_recovery_key(key: &Secret) -> bool {
    matches!(luft_recovery_key::read(key.bytes()), Reading::Key(_))
}

pub fn opens(device: &Path, header: Option<&Path>, key: &Secret) -> bool {
    let check = Tool::new("cryptsetup").args(["open", "--test-passphrase", "--key-file", "-"]);
    let check = match header {
        Some(header) => check.arg("--header").arg(header),
        None => check,
    };
    check.arg(device).input(key).succeeds()
}

pub fn opens_slot(device: &Path, slot: u32, key: &Secret) -> bool {
    Tool::new("cryptsetup")
        .args(["open", "--test-passphrase", "--key-file", "-", "--key-slot"])
        .arg(slot.to_string())
        .arg(device)
        .input(key)
        .succeeds()
}

pub fn unlock_key(device: &Path, header: Option<&Path>, typed: &Secret) -> Result<Secret> {
    let key = normalize(typed)?;
    ensure!(opens(device, header, &key), WrongKey);
    Ok(key)
}

pub fn add_keyslot(device: &Path, unlock: &Secret, new: &Secret, header: &Header) -> Result<u32> {
    add_keyslot_from(device, unlock, new, header, None)
}

pub(super) fn add_keyslot_from(
    device: &Path,
    unlock: &Secret,
    new: &Secret,
    header: &Header,
    current: Option<u32>,
) -> Result<u32> {
    add_from(
        device,
        unlock,
        new,
        header,
        current,
        &["--pbkdf", "argon2id"],
    )
}

pub(super) fn add_derived(
    device: &Path,
    unlock: &Secret,
    new: &super::account::SlotKey,
    header: &Header,
    current: Option<u32>,
) -> Result<u32> {
    add_from(
        device,
        unlock,
        new,
        header,
        current,
        &[
            "--pbkdf",
            "pbkdf2",
            "--hash",
            "sha256",
            "--pbkdf-force-iterations",
            "1000",
        ],
    )
}

fn add_from(
    device: &Path,
    unlock: &Secret,
    new: &Secret,
    header: &Header,
    current: Option<u32>,
    params: &[&str],
) -> Result<u32> {
    let slot = header.free_slot()?;
    let scratch = Scratch::empty()?;
    let new_key = scratch.write("new-key", new)?;
    let mut tool = Tool::new("cryptsetup").arg("luksAddKey");
    if let Some(current) = current {
        tool = tool.arg("--key-slot").arg(current.to_string());
    }
    tool.args(params)
        .args(["--batch-mode", "--key-file", "-", "--new-key-slot"])
        .arg(slot.to_string())
        .arg(device)
        .arg(&new_key)
        .input(unlock)
        .status()?;
    Ok(slot)
}

pub fn add_recovery_token(device: &Path, slot: u32) -> Result<()> {
    let token = Secret::from(format!(
        r#"{{"type":"{}","keyslots":["{slot}"]}}"#,
        luks::RECOVERY
    ));
    Tool::new("cryptsetup")
        .args(["token", "import", "--json-file", "-"])
        .arg(device)
        .input(&token)
        .status()
}

pub fn remove_tokens(device: &Path, header: &Header, kind: &str) -> Result<()> {
    for slot in header.slots_of(kind) {
        Tool::new("cryptsetup")
            .args(["luksKillSlot", "--batch-mode"])
            .arg(device)
            .arg(slot.to_string())
            .status()?;
    }
    for (id, _) in header.tokens.iter().filter(|(_, token)| token.kind == kind) {
        Tool::new("cryptsetup")
            .args(["token", "remove", "--token-id"])
            .arg(id.to_string())
            .arg(device)
            .status()?;
    }
    Ok(())
}

pub fn tpm_unavailable_reason() -> Option<String> {
    unavailable_reason(&tpm::detect())
}

pub fn unavailable_reason(tpm: &Tpm) -> Option<String> {
    if !tpm.usable {
        return Some(tpm.reason.clone());
    }
    if efi::shim_checks_off() {
        return Some("Secure Boot's checks were turned off with mokutil, so anything can start this computer and the TPM can't tell Luft from something made to look like it. Run mokutil --enable-validation, restart and confirm it on the blue screen, and the TPM can unlock the disk.".to_owned());
    }
    if matches!(efi::secure_boot(), SecureBoot::Off | SecureBoot::Setup) {
        return Some("Secure Boot is off, so anything can start this computer and the TPM can't tell Luft from something made to look like it. Turn Secure Boot on in the firmware settings, and the TPM can unlock the disk.".to_owned());
    }
    if !signing::shipped() || !efi::measured_uki() {
        return Some("Restart through Luft's signed startup first, so the TPM can check how the computer started.".to_owned());
    }
    if generations::retired_here() {
        return Some("This version of Luft is older than the ones the TPM unlocks this disk for. Start the newest version, and the TPM unlocks the disk by itself again.".to_owned());
    }
    if generations::beyond_the_tpm_here() {
        return Some("This computer's TPM can't check the key this version of Luft signs its startup with, so trusted startup can't be used with it.".to_owned());
    }
    None
}

pub(super) fn kill_slot(device: &Path, slot: u32) -> Result<()> {
    Tool::new("cryptsetup")
        .args(["luksKillSlot", "--batch-mode"])
        .arg(device)
        .arg(slot.to_string())
        .status()
}

pub fn remove_slot(device: &Path, header: &Header, slot: u32) -> Result<()> {
    kill_slot(device, slot)?;
    let holders = header
        .tokens
        .iter()
        .filter(|(_, token)| token.keyslots.contains(&slot.to_string()));
    for (id, _) in holders {
        Tool::new("cryptsetup")
            .args(["token", "remove", "--token-id"])
            .arg(id.to_string())
            .arg(device)
            .status()?;
    }
    Ok(())
}

pub fn enroll_tpm(
    device: &Path,
    unlock: &Secret,
    secure_boot_pcr: &str,
    public_key: &Path,
    replace: bool,
) -> Result<()> {
    Tool::new("systemd-cryptenroll")
        .arg("--unlock-key-file=/dev/stdin")
        .args(replace.then_some("--wipe-slot=tpm2"))
        .arg("--tpm2-device=auto")
        .arg(format!("--tpm2-pcrs=7:sha256={secure_boot_pcr}"))
        .arg(format!("--tpm2-public-key={}", public_key.display()))
        .arg("--tpm2-public-key-pcrs=11")
        .arg("--tpm2-pcrlock=")
        .arg("--tpm2-with-pin=no")
        .arg(device)
        .input(unlock)
        .status()
}
