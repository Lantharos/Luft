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

/// The free space on the volume, and how much of it a build has to leave alone.
#[derive(Clone, Copy)]
pub struct Space {
    free: u64,
    left: u64,
    /// How much may be installed at a time when what's installed gives its space back.
    pub piece: u64,
}

impl Space {
    /// What homes leave free for the system stays free, since open homes can't be saved to once
    /// the volume is full. A build that makes room in the end may use half of it on the way.
    pub fn now(makes_room: bool) -> Result<Self> {
        let volume = statvfs(STATE)?;
        let reserve = reserve(volume.f_blocks * volume.f_frsize);
        Ok(Self {
            free: volume.f_bavail * volume.f_frsize,
            left: if makes_room { reserve / 2 } else { reserve },
            piece: reserve / 8,
        })
    }

    pub fn fits(&self, needed: u64) -> bool {
        self.free >= self.left + needed
    }

    pub fn check(&self, needed: u64) -> Result<()> {
        if !self.fits(needed) {
            bail!(
                "There isn't enough free space for this. Make {} free and try again.",
                shown(self.left + needed - self.free)
            );
        }
        Ok(())
    }
}
