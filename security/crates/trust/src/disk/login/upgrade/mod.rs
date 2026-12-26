pub(super) mod import;
pub mod transition;

pub use import::import_accounts;

use std::io::Write;

use anyhow::{Context, Result};

use crate::system::firmware::efi;
use crate::system::secrets::creds;
use crate::system::secrets::secret::Secret;

const KEYS: &str = "UpgradeKeys";

/// Keeps the recovery keys someone typed until the upgrade to encrypted homes is done.
pub fn keep_keys(keys: &[Secret]) -> Result<()> {
    let keys: Vec<_> = keys.iter().map(Secret::bytes).collect();
    creds::keep_for_startup(KEYS, &Secret::new(keys.join(&b'\n')))
}

pub fn print_keys() -> Result<()> {
    let keys = creds::kept_for_startup(KEYS).context("No keys were kept for the upgrade")?;
    std::io::stdout().write_all(keys.bytes())?;
    Ok(())
}

pub fn forget_keys() -> Result<()> {
    Ok(efi::set_luft_variable(KEYS, None)?)
}
