use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::unlock::{keys, luks};
use crate::system::host::command::Tool;
use crate::system::secrets::secret::Secret;

pub(super) fn initialize(partition: &Path, recovery_key: &Secret) -> Result<()> {
    ensure!(
        keys::recovery_key(recovery_key).is_ok_and(|key| key == *recovery_key),
        "That isn't a recovery key Luft makes"
    );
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
