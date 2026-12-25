use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use sha2::{Digest, Sha256};

use super::{generations, keys, luks, volume};
use crate::errors::Unsupported;
use crate::keys::mok;
use crate::paths;
use crate::system::firmware::efi::{self, SecureBoot};
use crate::system::firmware::{eventlog, tpm};
use crate::system::secrets::secret::Secret;

const SEALED_TO: &str = "tpm-sealed-to";
const SEALED_FORBIDDEN: &str = "tpm-sealed-forbidden";
const PREDICTED: &str = "tpm-predicted";
const CHANGED: &str = "tpm-secure-boot-changed";
const INSTALLED: &str = "tpm-sealed-when-installed";
const SEALED_THIS_START: &str = "tpm-sealed";
const AHEAD: &str = "tpm-sealed-ahead";
const AHEAD_THIS_START: &str = "tpm-sealed-ahead";

fn read(name: &str) -> Option<String> {
    std::fs::read_to_string(volume::state().join(name))
        .ok()
        .map(|value| value.trim().to_owned())
}

fn write_in(state: &Path, name: &str, value: &str) -> Result<()> {
    paths::ensure_private(state)?;
    paths::write_private(&state.join(name), value.as_bytes())?;
    Ok(())
}

fn write(name: &str, value: &str) -> Result<()> {
    write_in(&volume::state(), name, value)
}

fn forget(name: &str) {
    let _ = std::fs::remove_file(volume::state().join(name));
}

fn forbidden_now() -> BTreeSet<String> {
    efi::signatures_in(&efi::forbidden_list())
        .iter()
        .map(|signature| eventlog::hex(&Sha256::digest([signature.kind, signature.data].concat())))
        .collect()
}

fn revocations_removed() -> bool {
    let now = forbidden_now();
    read(SEALED_FORBIDDEN)
        .unwrap_or_default()
        .lines()
        .any(|sealed| !now.contains(sealed))
}

pub fn secure_boot_changed() -> bool {
    volume::state().join(CHANGED).exists()
}

fn mark_changed() -> Result<()> {
    if !secure_boot_changed() {
        write(CHANGED, "")?;
        eprintln!(
            "Secure Boot settings changed in a way Luft didn't expect, so the TPM waits for an administrator to confirm them in Settings"
        );
    }
    Ok(())
}

fn remember_seal(state: &Path, secure_boot_pcr: &str) -> Result<()> {
    write_in(state, SEALED_TO, secure_boot_pcr)?;
    write_in(
        state,
        SEALED_FORBIDDEN,
        &forbidden_now().into_iter().collect::<Vec<_>>().join("\n"),
    )
}

pub fn sealed_this_start() -> bool {
    Path::new(paths::RUNTIME).join(SEALED_THIS_START).exists()
}

pub(super) fn seal_to(
    device: &Path,
    unlock: &Secret,
    pin: &Secret,
    secure_boot_pcr: &str,
) -> Result<()> {
    let state = volume::state();
    generations::link(device, unlock, pin, secure_boot_pcr, &state)?;
    write_in(Path::new(paths::RUNTIME), SEALED_THIS_START, "")?;
    remember_seal(&state, secure_boot_pcr)?;
    forget(CHANGED);
    forget(INSTALLED);
    forget(AHEAD);
    Ok(())
}

pub fn enroll(device: &Path, unlock: &Secret, pin: &Secret) -> Result<()> {
    if let Some(reason) = keys::tpm_unavailable_reason() {
        bail!(Unsupported(reason));
    }
    let now = tpm::secure_boot_pcr().context("The TPM didn't say how this computer started.")?;
    seal_to(device, unlock, pin, &now)
}

pub fn enroll_when_installed(device: &Path, unlock: &Secret, state: &Path) -> Result<()> {
    let now = tpm::secure_boot_pcr().context("The TPM didn't say how this computer started.")?;
    let installed = eventlog::secure_boot_pcr_with_keys(
        &now,
        &crate::keys::measured_certificates(true),
        efi::secure_boot() == SecureBoot::On,
    )
    .unwrap_or(now);
    generations::link(device, unlock, &Secret::default(), &installed, state)?;
    remember_seal(state, &installed)?;
    write_in(state, INSTALLED, "")
}

/// Lets the TPM also unlock the disk for the next image's startup, signed with `certificate`
/// and the TPM policy keys `policy_keys`, before that image first starts. The disk keeps its
/// keys for this image, so going back still unlocks. Returns whether it could.
pub fn link_for_next_image(certificate: &[u8], policy_keys: &[(u32, PathBuf)]) -> Result<bool> {
    let Some((device, unlock)) = sealed_disk() else {
        return Ok(false);
    };
    let now = tpm::secure_boot_pcr().context("The TPM didn't say how this computer started.")?;
    let mut certificates =
        crate::keys::measured_certificates(mok::next_key() == Some(mok::Enrollment::Enrolled));
    certificates.push(certificate.to_vec());
    let next = eventlog::secure_boot_pcr_with_keys(&now, &certificates, true)
        .context("The TPM's event log doesn't match how this computer started.")?;
    let state = volume::state();
    generations::link_also(&device, &unlock, &next, policy_keys, &state)?;
    remember_seal(&state, &next)?;
    write_in(&state, INSTALLED, "")?;
    Ok(true)
}

/// Gives the disk a second set of TPM keys for a start whose shim measures `certificates`,
/// beside the ones for a start like this one. Returns whether the disk has them.
fn seal_ahead(certificates: &[Vec<u8>]) -> Result<bool> {
    let Some(ahead) = tpm::secure_boot_pcr()
        .and_then(|now| eventlog::secure_boot_pcr_with_keys(&now, certificates, true))
    else {
        return Ok(false);
    };
    if [SEALED_TO, AHEAD]
        .into_iter()
        .any(|sealed| read(sealed).as_deref() == Some(ahead.as_str()))
    {
        return Ok(true);
    }
    let Some((device, unlock)) = sealed_disk() else {
        return Ok(false);
    };
    generations::link_ahead(&device, &unlock, &ahead, &volume::state())?;
    write(AHEAD, &ahead)?;
    write_in(Path::new(paths::RUNTIME), AHEAD_THIS_START, "")?;
    Ok(true)
}

/// Lets the TPM also unlock the disk once shim trusts the key Luft is moving to, which shim
/// then measures as well. The disk keeps its keys for a start without it, so a blue screen
/// left alone changes nothing. Returns whether it could.
pub fn link_for_next_key() -> Result<bool> {
    seal_ahead(&crate::keys::measured_certificates(true))
}

/// Lets the TPM also unlock the disk for a start through the boot menu trustd just put on the
/// EFI system partition, when it isn't signed with the keys this start measured.
pub fn link_for_own_startup() -> Result<bool> {
    if settled().is_none() {
        return Ok(false);
    }
    seal_ahead(&crate::keys::measured_certificates(
        mok::next_key() == Some(mok::Enrollment::Enrolled),
    ))
}

/// Brings the TPM's keys in line with this start once someone's sign-in opened the volume
/// they belong to, and prepares the ones the next start already needs.
pub fn follow_sign_in() -> Result<()> {
    follow_up()?;
    generations::follow_up()?;
    if mok::next_key() == Some(mok::Enrollment::Pending) {
        link_for_next_key()?;
    } else {
        link_for_own_startup()?;
    }
    Ok(())
}

fn settle_ahead(now: &str) -> Result<bool> {
    let Some(ahead) = read(AHEAD) else {
        return Ok(false);
    };
    let taken = ahead == now;
    let awaited = Path::new(paths::RUNTIME).join(AHEAD_THIS_START).exists()
        || mok::next_key() == Some(mok::Enrollment::Pending);
    if !taken && awaited {
        return Ok(false);
    }
    let device = volume::device().context("Missing the encrypted volume")?;
    let state = volume::state();
    generations::settle_ahead(&device, &state, taken)?;
    forget(AHEAD);
    if taken {
        remember_seal(&state, now)?;
        forget(CHANGED);
        eprintln!("The TPM unlocks the disk for the keys this computer now starts Luft with");
    }
    Ok(taken)
}

fn tpm_sealed_disk() -> Option<(PathBuf, Secret)> {
    if keys::tpm_unavailable_reason().is_some() {
        return None;
    }
    let header = volume::header(&volume::device()?).ok()??;
    if !header.has(luks::TPM2) || header.tpm_pin() {
        return None;
    }
    unlockable()
}

pub fn settled() -> Option<String> {
    let now = tpm::secure_boot_pcr()?;
    (read(SEALED_TO).as_deref() == Some(now.as_str())
        && !secure_boot_changed()
        && keys::tpm_unavailable_reason().is_none())
    .then_some(now)
}

pub fn unlockable() -> Option<(PathBuf, Secret)> {
    let device = volume::device()?;
    let unlock = volume::key(&device)?;
    Some((device, unlock))
}

fn sealed_disk() -> Option<(PathBuf, Secret)> {
    (efi::secure_boot() == SecureBoot::On)
        .then(tpm_sealed_disk)
        .flatten()
}

fn first_measured_start(now: &str) -> Result<()> {
    let Some((device, unlock)) = tpm_sealed_disk() else {
        return Ok(());
    };
    seal_to(&device, &unlock, &Secret::default(), now)?;
    eprintln!("Sealed the disk key to how this computer starts with Luft installed");
    Ok(())
}

/// Takes over a volume the TPM just opened without a note of what its keys are sealed to.
fn note_first_start(device: &Path, now: &str) -> Result<()> {
    if read(SEALED_TO).is_none() && volume::opened_by_tpm(device)? {
        remember_seal(&volume::state(), now)?;
    }
    Ok(())
}

pub fn follow_up() -> Result<()> {
    let (Some(device), Some(now)) = (volume::device(), tpm::secure_boot_pcr()) else {
        return Ok(());
    };
    note_first_start(&device, &now)?;
    let predicted = read(PREDICTED);
    forget(PREDICTED);
    if (read(SEALED_TO).as_deref() == Some(now.as_str()) || read(AHEAD).as_deref() == Some(&now))
        && settle_ahead(&now)?
    {
        return Ok(());
    }
    if read(SEALED_TO).as_deref() == Some(now.as_str()) {
        forget(CHANGED);
        if keys::tpm_unavailable_reason().is_none() {
            forget(INSTALLED);
        }
        return Ok(());
    }
    if volume::state().join(INSTALLED).exists() {
        return first_measured_start(&now);
    }
    let Some((device, unlock)) = sealed_disk() else {
        return Ok(());
    };
    if predicted.as_deref() != Some(now.as_str()) || revocations_removed() {
        return mark_changed();
    }
    seal_to(&device, &unlock, &Secret::default(), &now)?;
    eprintln!("The TPM unlocks the disk by itself again from the next start");
    Ok(())
}

pub fn accept_secure_boot_change() -> Result<()> {
    let now = tpm::secure_boot_pcr().context("The TPM didn't say how this computer started.")?;
    let (device, unlock) = sealed_disk().context(Unsupported(
        "The disk can't be linked to the security chip right now. Link it again instead."
            .to_owned(),
    ))?;
    seal_to(&device, &unlock, &Secret::default(), &now)
}

pub fn before_restart() -> Result<()> {
    if volume::device().is_none() || volume::state().join(INSTALLED).exists() {
        return Ok(());
    }
    let Some(next) = tpm::secure_boot_pcr().and_then(|now| eventlog::next_secure_boot_pcr(&now))
    else {
        return Ok(());
    };
    if secure_boot_changed() {
        return Ok(());
    }
    if revocations_removed() {
        eprintln!(
            "The forbidden list lost entries the disk key was sealed with, so the next start asks for the recovery key"
        );
        return Ok(());
    }
    write(PREDICTED, &next)?;
    if read(SEALED_TO).as_deref() == Some(next.as_str()) {
        return Ok(());
    }
    let Some((device, unlock)) = sealed_disk() else {
        return Ok(());
    };
    seal_to(&device, &unlock, &Secret::default(), &next)?;
    eprintln!("Sealed the disk key to the Secure Boot settings the next start measures");
    Ok(())
}
