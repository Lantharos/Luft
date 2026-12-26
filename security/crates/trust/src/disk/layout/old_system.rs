use std::path::{Component, Path};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::top_level::TopLevel;
use crate::disk::SystemDisk;
use crate::errors::Unsupported;
use crate::system::host::blocks;
use crate::system::host::command::Tool;

const RECORD: &str = "/var/lib/installer/old-system.json";
const SUBVOLUME_INODE: u64 = 256;

#[derive(Serialize, Deserialize)]
struct Record {
    subvolume: Option<String>,
    size: Option<u64>,
    #[serde(flatten)]
    rest: Map<String, Value>,
}

impl Record {
    fn load() -> Result<Self> {
        let text = std::fs::read_to_string(RECORD)
            .map_err(|_| Unsupported("There's no old system on this computer.".to_owned()))?;
        serde_json::from_str(&text).context("The old system's record can't be read")
    }

    fn save(&self) -> Result<()> {
        Ok(luft_atomic::replace(
            Path::new(RECORD),
            &serde_json::to_vec_pretty(self)?,
        )?)
    }
}

fn checked(subvolume: &str) -> Result<&Path> {
    let path = Path::new(subvolume);
    if subvolume.is_empty()
        || !path
            .components()
            .all(|part| matches!(part, Component::Normal(_)))
    {
        bail!(Unsupported(format!(
            "“{subvolume}” isn't a place inside Luft's file system."
        )));
    }
    Ok(path)
}

fn in_use(disk: &SystemDisk, subvolume: &Path) -> bool {
    let Ok(table) = std::fs::read_to_string("/proc/self/mountinfo") else {
        return true;
    };
    let source = blocks::kernel_name(&disk.root.source);
    table.lines().any(|line| {
        let Some((before, after)) = line.split_once(" - ") else {
            return false;
        };
        let device = after.split(' ').nth(1).map(Path::new);
        let root = before.split(' ').nth(3).unwrap_or_default();
        device.and_then(blocks::kernel_name) == source
            && Path::new(root.trim_start_matches('/')).starts_with(subvolume)
            && !root.trim_start_matches('/').is_empty()
    })
}

fn nested(top: &Path, subvolume: &Path) -> Result<Vec<String>> {
    let listing = Tool::new("btrfs")
        .args(["subvolume", "list"])
        .arg(top)
        .output()?;
    let mut inside: Vec<String> = listing
        .lines()
        .filter_map(|line| line.split_once(" path ").map(|(_, path)| path.to_owned()))
        .filter(|path| Path::new(path).starts_with(subvolume) && Path::new(path) != subvolume)
        .collect();
    inside.sort_by_key(|path| std::cmp::Reverse(Path::new(path).components().count()));
    Ok(inside)
}

fn is_subvolume(path: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    std::fs::metadata(path).is_ok_and(|metadata| metadata.ino() == SUBVOLUME_INODE)
}

fn delete_subvolume(path: &Path) -> Result<()> {
    Tool::new("btrfs")
        .args(["subvolume", "delete", "--commit-after"])
        .arg(path)
        .status()
}

fn remove_subvolume(subvolume: &str) -> Result<()> {
    let subvolume = checked(subvolume)?;
    let disk = SystemDisk::find()?;
    if in_use(&disk, subvolume) {
        bail!(Unsupported(
            "Luft is running from the old system's place, so it stays.".to_owned()
        ));
    }
    let top = TopLevel::mount(&disk)?;
    let target = top.path().join(subvolume);
    if !target.exists() {
        return Ok(());
    }
    for inner in nested(top.path(), subvolume)? {
        delete_subvolume(&top.path().join(inner))?;
    }
    if is_subvolume(&target) {
        delete_subvolume(&target)
    } else {
        std::fs::remove_dir_all(&target).context("The old system's files couldn't be removed")
    }
}

pub fn remove() -> Result<()> {
    let _working = super::claim()?;
    if let Some(subvolume) = &Record::load()?.subvolume {
        remove_subvolume(subvolume)?;
    }
    std::fs::remove_file(RECORD)?;
    Ok(())
}

/// What the old system takes on the drive, added up once and kept in its record, since nothing
/// changes it anymore.
pub fn size() -> Result<u64> {
    let record = Record::load()?;
    if let Some(size) = record.size {
        return Ok(size);
    }
    let Some(subvolume) = &record.subvolume else {
        return Ok(0);
    };
    let subvolume = checked(subvolume)?;
    let size = {
        let top = TopLevel::look_for_long(&SystemDisk::find()?)?;
        measure(&top.path().join(subvolume))?
    };
    if let Ok(_working) = super::claim()
        && let Ok(record) = Record::load()
    {
        Record {
            size: Some(size),
            ..record
        }
        .save()?;
    }
    Ok(size)
}

fn measure(folder: &Path) -> Result<u64> {
    Tool::new("ionice")
        .args(["--class", "idle", "du", "--summarize", "--block-size=1"])
        .arg(folder)
        .unhurried()
        .output()?
        .split_whitespace()
        .next()
        .and_then(|size| size.parse().ok())
        .context("The old system couldn't be measured")
}
