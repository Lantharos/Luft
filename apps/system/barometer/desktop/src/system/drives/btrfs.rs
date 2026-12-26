use std::collections::HashSet;
use std::fs;
use std::path::Path;

use crate::system::procfile::{ProcFile, read_number};

const MOUNTED: &str = "/sys/fs/btrfs";
const SECTOR: u64 = 512;
const OCCUPANTS: [&str; 5] = ["used", "reserved", "pinned", "readonly", "may_use"];
const KEPT_FOR_DATA: u64 = 1 << 30;
const GROWTH_SHARE: u64 = 8;
const MARGIN_SHARE: u64 = 50;

/// A mounted Btrfs file system. Every write waits once its metadata can neither fit more nor grow, however idle the drive is.
pub struct Btrfs {
    size: u64,
    allocated: Vec<ProcFile>,
    metadata_disk: ProcFile,
    metadata_total: ProcFile,
    metadata_occupants: Vec<ProcFile>,
}

impl Btrfs {
    pub fn mounted_on(devices: &HashSet<String>) -> Option<Self> {
        fs::read_dir(MOUNTED).ok()?.flatten().find_map(|entry| {
            let path = entry.path();
            devices
                .iter()
                .any(|device| path.join("devices").join(device).exists())
                .then(|| Self::open(&path))?
        })
    }

    fn open(path: &Path) -> Option<Self> {
        let file = |name: &str| ProcFile::open(path.join("allocation").join(name)).ok();
        Some(Self {
            size: fs::read_dir(path.join("devices"))
                .ok()?
                .flatten()
                .filter_map(|device| read_number::<u64>(device.path().join("size")))
                .sum::<u64>()
                * SECTOR,
            allocated: vec![
                file("data/disk_total")?,
                file("system/disk_total")?,
                file("metadata/disk_total")?,
            ],
            metadata_disk: file("metadata/disk_total")?,
            metadata_total: file("metadata/total_bytes")?,
            metadata_occupants: OCCUPANTS
                .iter()
                .map(|name| file(&format!("metadata/bytes_{name}")))
                .collect::<Option<_>>()?,
        })
    }

    pub fn metadata_full(&mut self) -> Option<bool> {
        let unallocated = self.size.saturating_sub(sum(&mut self.allocated)?);
        let total = self.metadata_total.number()?;
        let copies = self.metadata_disk.number::<u64>()? / total;
        let occupied = sum(&mut self.metadata_occupants)?;
        Some(full(unallocated / copies, total, occupied))
    }
}

fn full(unallocated: u64, total: u64, occupied: u64) -> bool {
    let growth = unallocated.saturating_sub(KEPT_FOR_DATA) / GROWTH_SHARE;
    occupied + total / MARGIN_SHARE > total + growth
}

fn sum(files: &mut [ProcFile]) -> Option<u64> {
    files.iter_mut().map(ProcFile::number::<u64>).sum()
}

#[cfg(test)]
mod tests {
    use super::full;

    const GIB: u64 = 1 << 30;

    #[test]
    fn metadata_is_full_while_its_reservations_leave_no_room() {
        let total = 35 * GIB / 2;
        assert!(full(3 * GIB / 2, total, 14 * GIB + 18 * GIB / 5));
        assert!(!full(3 * GIB / 2, total, 14 * GIB + GIB / 2));
        assert!(!full(20 * GIB, total, 14 * GIB + 18 * GIB / 5));
    }
}
