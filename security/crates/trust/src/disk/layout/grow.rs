use anyhow::{Context, Result, ensure};

use super::{drive, wait_claim};
use crate::disk::{home, login};
use crate::system::host::blocks;
use crate::system::host::command::Tool;
use crate::system::secrets::secret::Secret;

/// Gives the free space after the encrypted volume to it, and says how much that was.
pub fn grow(typed: &Secret) -> Result<u64> {
    let _working = wait_claim()?;
    let device = login::device()?;
    ensure!(home::machine_mounted(&device)?, "Sign in first");
    let key = login::volume_key(&device, typed)?;
    let name = blocks::kernel_name(&device).context("Missing encrypted storage")?;
    let before = blocks::size_bytes(&name);
    let path = device.display().to_string();
    let disk = drive::holding(&path)?;
    let part = disk
        .part(&path)
        .context("The encrypted storage isn't on its drive")?;
    if let Some(free) = disk.free_after(part.span.end()) {
        part.resize(free.end() - part.span.offset)?;
    }
    Tool::new("cryptsetup")
        .args(["resize", "--key-file", "-", home::MACHINE])
        .input(&key)
        .status()
        .context("The encrypted storage couldn't change its size")?;
    home::fill()?;
    Ok(blocks::size_bytes(&name).saturating_sub(before))
}
