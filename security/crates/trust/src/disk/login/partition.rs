use std::fs;
use std::path::{Path, PathBuf};

use crate::disk::unlock::startup;
use anyhow::{Context, Result, ensure};
use luft_meet::resize::{ROOT_TYPE, STATE_TYPE};

use super::account::DIRECTORY;
use super::credentials::fingerprint;
use crate::system::host::{blocks, command::Tool};

pub(in crate::disk) const ACCOUNTS: &str = "luft-accounts";
pub(super) const MARKER: &str = "/sysroot/luft-accounts";
pub(in crate::disk) const RECORDS: [&str; 2] = [MARKER, DIRECTORY];

pub(crate) fn installed() -> bool {
    Path::new(MARKER).exists()
}

pub(in crate::disk) fn device() -> Result<PathBuf> {
    let system = blocks::mount_at("/sysroot").context("Missing system volume")?;
    adjacent(&system.source)
}

pub(crate) fn device_fast() -> Result<PathBuf> {
    let system = blocks::mount_at("/sysroot").context("Missing system volume")?;
    adjacent_with(&system.source, false)
}

pub fn prepare_startup() -> Result<()> {
    let root = ["/sysroot/sysroot", "/sysroot"]
        .into_iter()
        .find_map(|mount| {
            blocks::mount_at(mount).filter(|volume| volume.source.starts_with("/dev"))
        })
        .context("Missing system volume")?;
    let partition = adjacent(&root.source)?;
    startup::prepare(&partition)?;
    if let Err(error) = fingerprint::prepare(&partition) {
        eprintln!("Fingerprint startup unavailable: {error:#}");
    }
    Ok(())
}

pub(super) fn check_type(device: &Path, expected: &str) -> Result<()> {
    let kind = Tool::new("blkid")
        .args([
            "--probe",
            "--output",
            "value",
            "--match-tag",
            "PART_ENTRY_TYPE",
        ])
        .arg(device)
        .output()?;
    ensure!(
        kind.trim().eq_ignore_ascii_case(expected),
        "Unexpected partition type for {}",
        device.display()
    );
    Ok(())
}

pub(in crate::disk) fn adjacent(system: &Path) -> Result<PathBuf> {
    adjacent_with(system, true)
}

pub(super) fn adjacent_with(system: &Path, probe: bool) -> Result<PathBuf> {
    let part = blocks::kernel_name(system).context("Missing system partition")?;
    let disk = blocks::disk_of(&part).context("Missing system disk")?;
    let check = |dev: &Path, name: &str, expected: &str| -> Result<()> {
        if !probe
            && let Some(kind) = blocks::partition_type(name)
            && kind.eq_ignore_ascii_case(expected)
        {
            return Ok(());
        }
        check_type(dev, expected)
    };
    check(system, &part, ROOT_TYPE)?;
    let end = fs::read_to_string(format!("/sys/class/block/{part}/start"))?
        .trim()
        .parse::<u64>()?
        + blocks::size_bytes(&part) / 512;
    let next = blocks::partitions_of(&disk)
        .into_iter()
        .find(|name| {
            fs::read_to_string(format!("/sys/class/block/{name}/start"))
                .is_ok_and(|start| start.trim() == end.to_string())
        })
        .context("Missing adjacent state partition")?;
    let state = blocks::device(&next);
    check(&state, &next, STATE_TYPE)?;
    Ok(state)
}
