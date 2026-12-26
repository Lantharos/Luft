use std::fs::{self, File};
use std::io::ErrorKind;

use anyhow::{Context, Result};
use rustix::ioctl::{Updater, ioctl, opcode};

use crate::state::{STATE, replace, state};

const FILE: &str = "damage";
const UNREADABLE: usize = 1;
const CORRUPTED: usize = 3;

#[repr(C)]
struct DeviceStats {
    device: u64,
    items: u64,
    flags: u64,
    values: [u64; 5],
    unused: [u64; 121],
}

/// How often btrfs found a block of the volume it couldn't read, or one that doesn't match its
/// checksum. It never counts back.
fn counted() -> Result<u64> {
    let mut stats = DeviceStats {
        device: 1,
        items: 5,
        flags: 0,
        values: [0; 5],
        unused: [0; 121],
    };
    // SAFETY: BTRFS_IOC_GET_DEV_STATS reads and fills a btrfs_ioctl_get_dev_stats, which
    // DeviceStats matches.
    unsafe {
        ioctl(
            File::open(STATE)?,
            Updater::<{ opcode::read_write::<DeviceStats>(0x94, 52) }, _>::new(&mut stats),
        )
    }
    .context("Asking for damage on the encrypted volume")?;
    Ok(stats.values[UNREADABLE] + stats.values[CORRUPTED])
}

fn noted() -> Result<u64> {
    match fs::read_to_string(state(FILE)) {
        Ok(text) => Ok(text.trim().parse().unwrap_or_default()),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(0),
        Err(error) => Err(error).context("Reading the noted damage"),
    }
}

/// Whether btrfs found damage since [`note`], which an object of the builds may have.
pub fn found() -> Result<bool> {
    Ok(counted()? > noted()?)
}

/// Remembers the damage there is, once every object in use was checked and repaired.
pub fn note() -> Result<()> {
    replace(&state(FILE), counted()?.to_string().as_bytes())
}
