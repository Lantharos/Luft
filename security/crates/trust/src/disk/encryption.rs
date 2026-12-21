use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};

use super::unlock::keys::{self, SHORTEST_PASSPHRASE};
use super::unlock::{luks, seal};
use crate::keys as signing;
use crate::system::firmware::efi::{self, SecureBoot};
use crate::system::firmware::tpm;
use crate::system::host::command::Tool;
use crate::system::secrets::secret::Secret;

const MAPPING: &str = "luft-installing";

fn check_recovery_key(recovery_key: &Secret) -> Result<()> {
    ensure!(
        keys::recovery_key(recovery_key).is_ok_and(|key| key == *recovery_key),
        "That isn't a recovery key Luft makes"
    );
    Ok(())
}

pub fn tpm_unlocks() -> bool {
    tpm::detect().usable && signing::shipped() && efi::secure_boot() == SecureBoot::On
}

pub(super) fn initialize(partition: &Path, recovery_key: &Secret) -> Result<()> {
    check_recovery_key(recovery_key)?;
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
        .args(["--pbkdf", "argon2id"])
        .arg(partition)
        .input(recovery_key)
        .status()
        .context("The disk couldn't be encrypted")?;
    keys::add_recovery_token(partition, 0)
}

pub fn format(partition: &Path, recovery_key: &Secret, passphrase: &Secret) -> Result<PathBuf> {
    ensure!(
        tpm_unlocks() || passphrase.text().chars().count() >= SHORTEST_PASSPHRASE,
        "Without a TPM and Secure Boot, the disk needs a passphrase of at least {SHORTEST_PASSPHRASE} characters"
    );
    initialize(partition, recovery_key)?;
    if !passphrase.is_empty() {
        let header = luks::read(partition, None, 0)?.context("The disk lost its encryption")?;
        keys::add_keyslot(partition, recovery_key, passphrase, &header)?;
    }
    luks::open_persistent(partition, MAPPING, recovery_key)?;
    Ok(Path::new("/dev/mapper").join(MAPPING))
}

pub fn seal(partition: &Path, recovery_key: &Secret, state: &Path) -> Result<()> {
    check_recovery_key(recovery_key)?;
    if !tpm_unlocks() {
        return Ok(());
    }
    seal::enroll_when_installed(partition, recovery_key, state)?;
    keys::escrow_in(state, recovery_key)
}
