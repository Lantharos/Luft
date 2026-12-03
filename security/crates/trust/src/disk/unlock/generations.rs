use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use anyhow::{Context, Result};
use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::luks::{self, Header};
use super::{keys, seal, without_key};
use crate::disk::SystemDisk;
use crate::paths;
use crate::system::firmware::{eventlog, tpm};
use crate::system::host::command::Tool;
use crate::system::secrets::secret::Secret;

const KEYS: &str = "/usr/lib/luft/pcr-keys";
const CURRENT: &str = "current";
const RECORD: &str = "tpm-generations.json";
const SIGNATURES: &str = "/run/systemd/tpm2-pcr-signature.json";

#[derive(Serialize, Deserialize, Clone, PartialEq, Eq, Debug)]
struct Deployment {
    id: String,
    generations: BTreeSet<u32>,
}

#[derive(Serialize, Deserialize, Default, PartialEq, Eq, Debug)]
struct Record {
    slots: BTreeMap<u32, u32>,
    #[serde(default)]
    ahead: BTreeMap<u32, u32>,
    retired: BTreeSet<u32>,
    booted: Option<Deployment>,
    before: Option<Deployment>,
}

pub fn public_key(generation: u32) -> PathBuf {
    Path::new(KEYS).join(format!("{generation}.pem"))
}

pub fn shipped() -> BTreeSet<u32> {
    std::fs::read_dir(KEYS)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            (path.extension()? == "pem")
                .then(|| path.file_stem()?.to_str()?.parse().ok())
                .flatten()
        })
        .collect()
}

pub fn current() -> Option<u32> {
    let generation = std::fs::read_to_string(Path::new(KEYS).join(CURRENT))
        .ok()?
        .trim()
        .parse()
        .ok()?;
    public_key(generation).exists().then_some(generation)
}

fn hex_bytes(text: &str) -> Option<Vec<u8>> {
    text.as_bytes()
        .chunks(2)
        .map(|pair| u8::from_str_radix(std::str::from_utf8(pair).ok()?, 16).ok())
        .collect()
}

fn modulus(public_key: &Path) -> Option<Vec<u8>> {
    let printed = Tool::new("openssl")
        .args(["rsa", "-pubin", "-noout", "-modulus", "-in"])
        .arg(public_key)
        .output()
        .ok()?;
    hex_bytes(printed.trim().strip_prefix("Modulus=")?)
}

fn fingerprint(public_key: &Path) -> Option<String> {
    let der = Tool::new("openssl")
        .args(["pkey", "-pubin", "-outform", "DER", "-in"])
        .arg(public_key)
        .output_bytes()
        .ok()?;
    Some(eventlog::hex(&Sha256::digest(der)))
}

#[derive(Deserialize)]
struct PolicySignature {
    pkfp: String,
    pol: String,
    sig: String,
    #[serde(rename = "ref")]
    reference: Option<String>,
}

/// The digest this start's startup image had signed with the key of `fingerprint`, and that
/// signature, when the computer started through a signed startup image.
fn signed_this_start(fingerprint: &str) -> Option<(Vec<u8>, Vec<u8>)> {
    let signatures: BTreeMap<String, Vec<PolicySignature>> =
        serde_json::from_slice(&std::fs::read(SIGNATURES).ok()?).ok()?;
    let signature = signatures.get("sha256")?.iter().find(|signature| {
        signature.reference.is_none() && signature.pkfp.eq_ignore_ascii_case(fingerprint)
    })?;
    Some((
        Sha256::digest(hex_bytes(&signature.pol)?).to_vec(),
        BASE64.decode(&signature.sig).ok()?,
    ))
}

/// Whether the TPM can check signatures by `public_key`: it has to take keys of that size,
/// and verify the one this start's startup image carries, when there is one.
fn checked_by_tpm(public_key: &Path) -> Result<bool> {
    let modulus = modulus(public_key)
        .with_context(|| format!("{} isn't an RSA key", public_key.display()))?;
    if !tpm::checks_rsa((modulus.len() * 8) as u16)? {
        return Ok(false);
    }
    match fingerprint(public_key).and_then(|fingerprint| signed_this_start(&fingerprint)) {
        Some((digest, signature)) => tpm::verifies_rsa(&modulus, &digest, &signature),
        None => Ok(true),
    }
}

/// The shipped generations whose signatures this computer's TPM can check.
pub fn checkable() -> Result<BTreeSet<u32>> {
    static CHECKABLE: OnceLock<BTreeSet<u32>> = OnceLock::new();
    if let Some(checkable) = CHECKABLE.get() {
        return Ok(checkable.clone());
    }
    let mut checkable = BTreeSet::new();
    for generation in shipped() {
        if checked_by_tpm(&public_key(generation))? {
            checkable.insert(generation);
        }
    }
    Ok(CHECKABLE.get_or_init(|| checkable).clone())
}

/// The shipped generations this computer's TPM can't check, so it never unlocks the disk
/// for a startup image signed with those alone.
pub fn beyond_the_tpm() -> Result<BTreeSet<u32>> {
    Ok(shipped().difference(&checkable()?).copied().collect())
}

fn deployment_id() -> Option<String> {
    std::fs::read_to_string("/proc/cmdline")
        .ok()?
        .split_whitespace()
        .find_map(|argument| argument.strip_prefix("composefs="))
        .map(str::to_owned)
}

impl Record {
    fn load(state: &Path) -> Self {
        std::fs::read(state.join(RECORD))
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }

    fn save(&self, state: &Path) -> Result<()> {
        paths::ensure_private(state)?;
        paths::write_private(&state.join(RECORD), &serde_json::to_vec(self)?)?;
        Ok(())
    }

    fn started(&mut self, id: String, generations: BTreeSet<u32>) {
        if self.booted.as_ref().is_some_and(|booted| booted.id == id) {
            return;
        }
        self.before = self.booted.replace(Deployment { id, generations });
    }

    fn linkable(&self, generations: &BTreeSet<u32>) -> BTreeSet<u32> {
        generations.difference(&self.retired).copied().collect()
    }

    /// The newest key the TPM can check for each of the two installed versions, or for an
    /// image shipping `shipped` while neither has started. `beyond` are the keys it can't.
    fn wanted(&self, shipped: &BTreeSet<u32>, beyond: &BTreeSet<u32>) -> BTreeSet<u32> {
        let newest = |generations: &BTreeSet<u32>| {
            self.linkable(generations)
                .into_iter()
                .rfind(|generation| !beyond.contains(generation))
        };
        let Some(booted) = &self.booted else {
            return newest(shipped).into_iter().collect();
        };
        [Some(booted), self.before.as_ref()]
            .into_iter()
            .flatten()
            .filter_map(|deployment| newest(&deployment.generations))
            .collect()
    }

    fn missing(&self, shipped: &BTreeSet<u32>, beyond: &BTreeSet<u32>) -> Vec<u32> {
        self.wanted(shipped, beyond)
            .into_iter()
            .filter(|generation| {
                shipped.contains(generation) && !self.slots.contains_key(generation)
            })
            .collect()
    }

    fn unused(&self, shipped: &BTreeSet<u32>, beyond: &BTreeSet<u32>) -> Vec<u32> {
        let wanted = self.wanted(shipped, beyond);
        self.slots
            .keys()
            .copied()
            .filter(|generation| !wanted.contains(generation))
            .collect()
    }
}

fn signed_slots(header: &Header) -> BTreeSet<u32> {
    header
        .tokens
        .iter()
        .filter(|(_, token)| token.kind == luks::TPM2 && !without_key::sealed_here(token))
        .flat_map(|(_, token)| token.keyslots.iter().filter_map(|slot| slot.parse().ok()))
        .collect()
}

fn read(device: &Path) -> Result<Header> {
    luks::read(device, None, 0)?.context("The disk lost its encryption")
}

fn enroll(
    device: &Path,
    unlock: &Secret,
    pin: &Secret,
    secure_boot_pcr: &str,
    public_key: &Path,
    replace: bool,
) -> Result<u32> {
    let before = signed_slots(&read(device)?);
    keys::enroll_tpm(device, unlock, pin, secure_boot_pcr, public_key, replace)?;
    signed_slots(&read(device)?)
        .into_iter()
        .find(|slot| replace || !before.contains(slot))
        .context("The TPM's key didn't get a keyslot")
}

pub fn retired_here() -> bool {
    Record::load(Path::new(paths::STATE))
        .linkable(&shipped())
        .is_empty()
}

pub fn beyond_the_tpm_here() -> bool {
    beyond_the_tpm().is_ok_and(|beyond| {
        Record::load(Path::new(paths::STATE))
            .linkable(&shipped())
            .is_subset(&beyond)
    })
}

pub fn link(
    device: &Path,
    unlock: &Secret,
    pin: &Secret,
    secure_boot_pcr: &str,
    state: &Path,
) -> Result<()> {
    let mut record = Record::load(state);
    record.slots.clear();
    record.ahead.clear();
    let shipped = shipped();
    let wanted = record.wanted(&shipped, &beyond_the_tpm()?);
    for (index, generation) in wanted.intersection(&shipped).copied().enumerate() {
        let slot = enroll(
            device,
            unlock,
            pin,
            secure_boot_pcr,
            &public_key(generation),
            index == 0,
        )?;
        record.slots.insert(generation, slot);
    }
    record.save(state)
}

/// Adds a second key for each generation this image ships, sealed to what a start will measure
/// once shim trusts another key of Luft's, and keeps the ones for a start as it is now.
pub fn link_ahead(
    device: &Path,
    unlock: &Secret,
    secure_boot_pcr: &str,
    state: &Path,
) -> Result<()> {
    let mut record = Record::load(state);
    let shipped = shipped();
    for generation in record
        .slots
        .keys()
        .copied()
        .filter(|generation| shipped.contains(generation))
        .collect::<Vec<_>>()
    {
        if let Some(slot) = record.ahead.remove(&generation) {
            remove(device, slot)?;
        }
        let slot = enroll(
            device,
            unlock,
            &Secret::default(),
            secure_boot_pcr,
            &public_key(generation),
            false,
        )?;
        record.ahead.insert(generation, slot);
        record.save(state)?;
    }
    Ok(())
}

/// Keeps the keys made ahead and drops the others once a start measured what they were made
/// for, or drops the ones made ahead when that start isn't coming.
pub fn settle_ahead(device: &Path, state: &Path, taken: bool) -> Result<()> {
    let mut record = Record::load(state);
    let ahead = std::mem::take(&mut record.ahead);
    let dropped = if taken {
        std::mem::replace(&mut record.slots, ahead)
    } else {
        ahead
    };
    for slot in dropped.into_values() {
        remove(device, slot)?;
    }
    record.save(state)
}

/// Adds keys for the TPM policy keys of another image, keeping those of this one.
pub fn link_also(
    device: &Path,
    unlock: &Secret,
    secure_boot_pcr: &str,
    policy_keys: &[(u32, PathBuf)],
    state: &Path,
) -> Result<()> {
    let mut record = Record::load(state);
    for (generation, public_key) in policy_keys {
        if let Some(slot) = record.slots.remove(generation) {
            remove(device, slot)?;
        }
        let slot = enroll(
            device,
            unlock,
            &Secret::default(),
            secure_boot_pcr,
            public_key,
            false,
        )?;
        record.slots.insert(*generation, slot);
        record.retired.remove(generation);
        record.save(state)?;
    }
    Ok(())
}

fn remove(device: &Path, slot: u32) -> Result<()> {
    let header = read(device)?;
    keys::remove_slot(device, &header, slot)
}

pub fn follow_up() -> Result<()> {
    let Some(id) = deployment_id() else {
        return Ok(());
    };
    let state = Path::new(paths::STATE);
    let shipped = shipped();
    let mut record = Record::load(state);
    let known = Record::load(state);
    record.started(id, shipped.clone());
    let Some(secure_boot_pcr) = seal::settled() else {
        return if record == known {
            Ok(())
        } else {
            record.save(state)
        };
    };
    let Ok(disk) = SystemDisk::find() else {
        return Ok(());
    };
    let device = disk.device();
    let Some(header) = disk.header()? else {
        return record.save(state);
    };
    let signed = signed_slots(&header);
    if signed.is_empty() {
        record.slots.clear();
    }
    if signed.is_empty() || header.tpm_pin() {
        return record.save(state);
    }
    let tracked: BTreeSet<u32> = record
        .slots
        .values()
        .chain(record.ahead.values())
        .copied()
        .collect();
    if tracked != signed {
        record.save(state)?;
        let (device, unlock) = seal::unlockable().context(
            "The TPM's disk keys aren't the ones Luft keeps track of, and nothing here opens the disk to link them again",
        )?;
        return link(
            &device,
            &unlock,
            &Secret::default(),
            &secure_boot_pcr,
            state,
        );
    }
    let beyond = beyond_the_tpm()?;
    for generation in &beyond {
        eprintln!(
            "This computer's TPM can't check policy key {generation}, so it won't unlock the disk for startup images signed with that key alone"
        );
    }
    for generation in record.missing(&shipped, &beyond) {
        let (_, unlock) = seal::unlockable()
            .context("Nothing here opens the disk to link the TPM for newer startup images")?;
        let slot = enroll(
            &device,
            &unlock,
            &Secret::default(),
            &secure_boot_pcr,
            &public_key(generation),
            false,
        )?;
        record.slots.insert(generation, slot);
        record.save(state)?;
        eprintln!(
            "The TPM now also unlocks the disk for startup images signed with policy key {generation}"
        );
    }
    record.retired.extend(record.unused(&shipped, &beyond));
    record.save(state)?;
    for generation in record.retired.clone() {
        if let Some(slot) = record.slots.remove(&generation) {
            remove(&device, slot)?;
            record.save(state)?;
            eprintln!(
                "Startup images signed with policy key {generation} no longer unlock the disk"
            );
        }
    }
    record.save(state)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn started(record: &mut Record, id: &str, generations: &[u32]) {
        record.started(id.to_owned(), generations.iter().copied().collect());
    }

    #[test]
    fn an_older_key_stops_unlocking_once_both_installed_versions_are_signed_with_a_newer_one() {
        let none = BTreeSet::new();
        let mut record = Record::default();
        record.slots.insert(1, 1);
        started(&mut record, "old", &[1]);
        assert!(record.unused(&[1].into(), &none).is_empty());
        started(&mut record, "both", &[1, 2]);
        assert_eq!(record.missing(&[1, 2].into(), &none), vec![2]);
        record.slots.insert(2, 2);
        assert!(record.unused(&[1, 2].into(), &none).is_empty());
        started(&mut record, "still both", &[1, 2]);
        assert_eq!(record.unused(&[1, 2].into(), &none), vec![1]);
        record.slots.remove(&1);
        record.retired.insert(1);
        started(&mut record, "old", &[1]);
        assert!(record.missing(&[1].into(), &none).is_empty());
        assert!(record.linkable(&[1].into()).is_empty());
        assert_eq!(record.linkable(&[1, 2].into()), [2].into());
    }

    #[test]
    fn a_tpm_that_cannot_check_the_newer_key_keeps_the_older_one() {
        let beyond = BTreeSet::from([3]);
        let mut record = Record::default();
        record.slots.insert(2, 1);
        started(&mut record, "older", &[2]);
        started(&mut record, "both", &[2, 3]);
        started(&mut record, "still both", &[2, 3]);
        assert!(record.missing(&[2, 3].into(), &beyond).is_empty());
        assert!(record.unused(&[2, 3].into(), &beyond).is_empty());
        started(&mut record, "newer only", &[3]);
        assert!(record.unused(&[3].into(), &beyond).is_empty());
        started(&mut record, "newer only again", &[3]);
        assert_eq!(record.unused(&[3].into(), &beyond), vec![2]);
    }

    #[test]
    fn a_new_installation_links_only_the_newest_key_the_tpm_can_check() {
        let record = Record::default();
        assert_eq!(record.wanted(&[2, 3].into(), &[].into()), [3].into());
        assert_eq!(record.wanted(&[2, 3].into(), &[3].into()), [2].into());
    }
}
