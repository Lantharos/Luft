use anyhow::{Context, Result, bail};

use super::passphrase::{Encryption, encrypted};
use super::record::Record;
use crate::disk::unlock::keys;
use crate::errors::{Busy, NeedsKey, Unsupported};
use crate::system::host::command::Tool;
use crate::system::secrets::secret::Secret;

const SECTOR: u64 = 512;

/// Makes what an open drive holds `size` bytes, or as big as its partition lets it be for none.
pub fn resize(device: &str, size: u64, typed: &Secret) -> Result<()> {
    let (target, encryption) = encrypted(device)?;
    if let Encryption::Luks2(header) = &encryption
        && header.reencrypting.is_some()
    {
        bail!(Busy);
    }
    let mapping = target
        .active_mapping()
        .context(Unsupported("Unlock the drive first.".to_owned()))?;
    let key = match Record::load(encryption.uuid()) {
        Some(record) => super::unlock_key(&target, &record, typed)?,
        None if typed.is_empty() => bail!(NeedsKey),
        None => keys::unlock_key(&target.device, None, typed)?,
    };
    Tool::new("cryptsetup")
        .args(["resize", "--key-file", "-"])
        .args((size > 0).then(|| format!("--size={}", size / SECTOR)))
        .arg(&mapping)
        .input(&key)
        .status()
        .context("What the drive holds couldn't be resized.")
}
