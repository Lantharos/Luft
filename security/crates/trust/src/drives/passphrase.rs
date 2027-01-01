use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};

use super::target::Target;
use crate::disk::unlock::keys::{self, SHORTEST_PASSPHRASE};
use crate::disk::unlock::luks::{self, Header};
use crate::errors::{Unsupported, WrongKey};
use crate::system::host::command::Tool;
use crate::system::secrets::scratch::Scratch;
use crate::system::secrets::secret::Secret;

pub(super) enum Encryption {
    Luks1(String),
    Luks2(Header),
}

impl Encryption {
    pub(super) fn uuid(&self) -> &str {
        match self {
            Self::Luks1(uuid) => uuid,
            Self::Luks2(header) => &header.uuid,
        }
    }
}

pub(super) fn encrypted(device: &str) -> Result<(Target, Encryption)> {
    let target = Target::find(device)?;
    target.require_apart_from_luft()?;
    let encryption = match luks::read(&target.device, None, target.size())? {
        Some(header) => Encryption::Luks2(header),
        None => Encryption::Luks1(
            luks::older(&target.device)?
                .context(Unsupported("It doesn't have LUKS encryption.".to_owned()))?,
        ),
    };
    Ok((target, encryption))
}

/// The slot of an encrypted drive that `current` opens and only a passphrase uses, where the
/// format tells them apart.
fn passphrase_slot(
    target: &Target,
    encryption: &Encryption,
    current: &Secret,
) -> Result<Option<u32>> {
    let Encryption::Luks2(header) = encryption else {
        if !keys::opens(&target.device, None, current) {
            bail!(WrongKey);
        }
        return Ok(None);
    };
    if header.reencrypting.is_some() {
        bail!(Unsupported(
            "Its passphrase can change once it's done being encrypted.".to_owned()
        ));
    }
    let slot = header
        .passphrase_slots()
        .into_iter()
        .find(|slot| keys::opens_slot(&target.device, *slot, current))
        .ok_or(WrongKey)?;
    Ok(Some(slot))
}

pub fn unlock(device: &str, typed: &Secret) -> Result<PathBuf> {
    let (target, encryption) = encrypted(device)?;
    if let Some(open) = target.active_mapping() {
        return Ok(Path::new("/dev/mapper").join(open));
    }
    let key = keys::normalize(typed)?;
    if !keys::opens(&target.device, None, &key) {
        bail!(WrongKey);
    }
    let mapping = format!("luks-{}", encryption.uuid());
    Tool::new("cryptsetup")
        .args(["open", "--key-file", "-"])
        .arg(&target.device)
        .arg(&mapping)
        .input(&key)
        .status()
        .context("The drive couldn't be opened.")?;
    Ok(Path::new("/dev/mapper").join(mapping))
}

pub fn change(device: &str, current: &Secret, new: &Secret) -> Result<()> {
    let (target, encryption) = encrypted(device)?;
    if new.text().chars().count() < SHORTEST_PASSPHRASE {
        bail!(Unsupported(format!(
            "Choose a passphrase of at least {SHORTEST_PASSPHRASE} characters."
        )));
    }
    let slot = passphrase_slot(&target, &encryption, current)?;
    let scratch = Scratch::empty()?;
    let new_key = scratch.write("new-key", new)?;
    Tool::new("cryptsetup")
        .args(["luksChangeKey", "--batch-mode", "--key-file", "-"])
        .args(slot.map(|slot| format!("--key-slot={slot}")))
        .arg(&target.device)
        .arg(&new_key)
        .input(current)
        .status()
        .context("The passphrase couldn't be changed.")
}
