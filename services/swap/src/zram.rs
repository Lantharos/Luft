use std::fs::{self, OpenOptions};
use std::os::unix::fs::FileExt;
use std::path::Path;

use anyhow::{Context, Result};

use crate::files::{header, swap_on};
use crate::plan::GIB;

const DEVICE: &str = "/dev/zram0";
const SETTINGS: &str = "/sys/block/zram0";
const LARGEST: u64 = 8 * GIB;
const PRIORITY: u32 = 100;
const VM_SETTINGS: [(&str, &str); 2] = [
    ("/proc/sys/vm/swappiness", "180"),
    ("/proc/sys/vm/page-cluster", "0"),
];

pub fn size(memory: u64) -> u64 {
    memory.min(LARGEST) / 4096 * 4096
}

pub fn start(memory: u64) -> Result<()> {
    let settings = Path::new(SETTINGS);
    if fs::read_to_string(settings.join("initstate"))?.trim() == "1" {
        return Ok(());
    }
    let size = size(memory);
    fs::write(settings.join("comp_algorithm"), "zstd").context("zram doesn't offer zstd")?;
    fs::write(settings.join("disksize"), size.to_string()).context("couldn't size zram")?;
    let device = OpenOptions::new().write(true).open(DEVICE)?;
    device.write_all_at(&header(size, rustix::param::page_size())?, 0)?;
    device.sync_all()?;
    swap_on(Path::new(DEVICE), PRIORITY)?;
    for (setting, value) in VM_SETTINGS {
        fs::write(setting, value).with_context(|| format!("couldn't set {setting}"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn holds_as_much_as_memory_up_to_8_gb() {
        assert_eq!(size(4 * GIB), 4 * GIB);
        assert_eq!(size(32 * GIB), 8 * GIB);
    }
}
