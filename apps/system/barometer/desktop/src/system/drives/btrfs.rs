use std::collections::HashSet;
use std::fs;
use std::path::Path;

use crate::system::procfile::read_number;

const MOUNTED: &str = "/sys/fs/btrfs";
const SECTOR: u64 = 512;
const PROFILES: [&str; 3] = ["data", "metadata", "system"];
const OCCUPANTS: [&str; 5] = ["used", "reserved", "pinned", "readonly", "may_use"];
const LARGEST_CHUNK: u64 = 1 << 30;
const CHUNK_SHARE: u64 = 10;
const GROWTH_SHARE: u64 = 64;
const MARGIN_SHARE: u64 = 50;

/// Whether a Btrfs file system on these devices makes every change wait, however idle the drive is, because its metadata can neither fit more nor grow.
pub fn metadata_full(devices: &HashSet<String>) -> bool {
    let Ok(mounted) = fs::read_dir(MOUNTED) else {
        return false;
    };
    mounted
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            devices
                .iter()
                .any(|device| path.join("devices").join(device).exists())
        })
        .any(|path| Room::read(&path).is_some_and(|room| room.full()))
}

struct Room {
    size: u64,
    unallocated: u64,
    copies: u64,
    total: u64,
    occupied: u64,
}

impl Room {
    fn read(path: &Path) -> Option<Self> {
        let number = |name: String| read_number::<u64>(path.join("allocation").join(name));
        let size = fs::read_dir(path.join("devices"))
            .ok()?
            .flatten()
            .filter_map(|device| read_number::<u64>(device.path().join("size")))
            .sum::<u64>()
            * SECTOR;
        let allocated = PROFILES
            .iter()
            .map(|profile| number(format!("{profile}/disk_total")))
            .sum::<Option<u64>>()?;
        let total = number("metadata/total_bytes".into())?;
        Some(Self {
            size,
            unallocated: size.saturating_sub(allocated),
            copies: number("metadata/disk_total".into())?.checked_div(total)?,
            total,
            occupied: OCCUPANTS
                .iter()
                .map(|occupant| number(format!("metadata/bytes_{occupant}")))
                .sum::<Option<u64>>()?,
        })
    }

    fn full(&self) -> bool {
        let chunk = LARGEST_CHUNK.min(self.size / CHUNK_SHARE);
        let growth = (self.unallocated / self.copies).saturating_sub(chunk) / GROWTH_SHARE;
        self.occupied + self.total / MARGIN_SHARE > self.total + growth
    }
}

#[cfg(test)]
mod tests {
    use super::Room;

    const MIB: u64 = 1 << 20;

    #[test]
    fn metadata_is_full_once_reservations_exceed_what_the_kernel_lends() {
        let room = |unallocated: u64, may_use: u64| Room {
            size: 952_841 * MIB,
            unallocated: unallocated * MIB,
            copies: 2,
            total: 18_944 * MIB,
            occupied: (14_511 + may_use) * MIB,
        };
        assert!(!room(16_397, 3_877).full());
        assert!(room(16_397, 4_556).full());
        assert!(!room(200_000, 4_556).full());
    }
}
