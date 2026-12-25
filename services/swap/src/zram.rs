use std::fs::{self, OpenOptions};
use std::io;
use std::os::unix::fs::FileExt;
use std::path::Path;

use anyhow::{Context, Result};

use crate::files::{header, swap_off, swap_on};
use crate::plan::GIB;
use crate::system;

const DEVICE: &str = "/dev/zram0";
const SETTINGS: &str = "/sys/block/zram0";
const LARGEST: u64 = 8 * GIB;
const PRIORITY: u32 = 100;
const SWAPPINESS: &str = "/proc/sys/vm/swappiness";
const PAGE_CLUSTER: &str = "/proc/sys/vm/page-cluster";
const COMPRESSED: [(&str, &str); 2] = [(SWAPPINESS, "180"), (PAGE_CLUSTER, "0")];
const FILES: [(&str, &str); 2] = [(SWAPPINESS, "133"), (PAGE_CLUSTER, "3")];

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
    set(COMPRESSED)
}

pub fn used() -> io::Result<Option<u64>> {
    system::used(DEVICE)
}

pub fn stop() -> Result<()> {
    swap_off(Path::new(DEVICE))?;
    fs::write(Path::new(SETTINGS).join("reset"), "1").context("couldn't give back zram")?;
    set(FILES)
}

fn set(settings: [(&str, &str); 2]) -> Result<()> {
    for (setting, value) in settings {
        fs::write(setting, value).with_context(|| format!("couldn't set {setting}"))?;
    }
    Ok(())
}
