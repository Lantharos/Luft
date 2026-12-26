use anyhow::{Result, bail};
use luft_storage::reserve;
use rustix::fs::statvfs;

use crate::state::STATE;

const MB: u64 = 1_000_000;
const GB: u64 = 1_000 * MB;

fn shown(bytes: u64) -> String {
    if bytes < GB {
        format!("{} MB", bytes.div_ceil(MB))
    } else {
        let tenths = bytes.div_ceil(GB / 10);
        format!("{}.{} GB", tenths / 10, tenths % 10)
    }
}

/// Refuses to go on when writing `needed` bytes would use up what homes leave free for the
/// system, since open homes can't be saved to once the volume is full.
pub fn check(needed: u64) -> Result<()> {
    let volume = statvfs(STATE)?;
    let free = volume.f_bavail * volume.f_frsize;
    let wanted = reserve(volume.f_blocks * volume.f_frsize) + needed;
    if free < wanted {
        bail!(
            "There isn't enough free space for this. Make {} free and try again.",
            shown(wanted - free)
        );
    }
    Ok(())
}
