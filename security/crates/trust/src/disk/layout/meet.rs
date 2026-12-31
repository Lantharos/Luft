use std::path::{Path, PathBuf};

use anyhow::Result;
use luft_meet::handoff::Role;
use luft_meet::{Folder, Handoff};

use super::drive::{self, Part};
use crate::disk::SystemDisk;
use crate::paths;
use crate::system::firmware::efi;
use crate::system::host::beneath::remove_beneath;
use crate::system::host::command::Tool;

const RECORD: &str = "meet.json";
const SCRATCH: &str = "/run/trustd/meet";

fn made_by_meet(part: &Part, role: Role) -> bool {
    part.kind.eq_ignore_ascii_case(role.partition_type())
        && part.filesystem == role.filesystem()
        && part.label.eq_ignore_ascii_case(role.label())
}

/// Removes what Meet Luft put on the drive to install Luft from.
pub fn clear_up() -> Result<()> {
    let record = paths::state(RECORD);
    let Ok(text) = std::fs::read_to_string(&record) else {
        return Ok(());
    };
    let cleared = Handoff::parse(&text)
        .map_err(anyhow::Error::msg)
        .and_then(|handoff| remove(&handoff));
    let _ = std::fs::remove_file(record);
    cleared
}

fn remove(handoff: &Handoff) -> Result<()> {
    let disk = drive::holding(&SystemDisk::find()?.device().display().to_string())?;
    attempt(forget_start_entry(handoff.boot_entry));
    if let Some(folder) = handoff.folder() {
        attempt(remove_folder(folder));
        return Ok(());
    }
    let made = disk.parts.iter().filter(|part| {
        handoff
            .partitions()
            .any(|(role, guid)| part.uuid == guid && made_by_meet(part, role))
    });
    for part in made {
        attempt(part.delete());
    }
    Ok(())
}

fn attempt(removed: Result<()>) {
    if let Err(error) = removed {
        eprintln!("Something of Meet Luft's stays: {error:#}");
    }
}

fn forget_start_entry(number: u16) -> Result<()> {
    if efi::global_variable(&format!("Boot{number:04X}")).is_none() {
        return Ok(());
    }
    Tool::new("efibootmgr")
        .args([
            "--quiet",
            "--bootnum",
            &format!("{number:04X}"),
            "--delete-bootnum",
        ])
        .status()
}

struct Opened(PathBuf);

impl Opened {
    fn mount(device: &str, options: &str, at: &Path) -> Result<Self> {
        paths::ensure_private(at)?;
        let mut mount = Tool::new("mount");
        if !options.is_empty() {
            mount = mount.args(["-o", options]);
        }
        mount.arg(device).arg(at).status()?;
        Ok(Self(at.to_owned()))
    }
}

impl Drop for Opened {
    fn drop(&mut self) {
        let _ = Tool::new("umount").arg(&self.0).status();
    }
}

fn remove_folder(folder: &Folder) -> Result<()> {
    let scratch = Path::new(SCRATCH);
    let esp = format!("/dev/disk/by-partuuid/{}", folder.esp);
    {
        let opened = Opened::mount(&esp, "", &scratch.join("esp"))?;
        remove_beneath(&opened.0, &folder.loader)?;
    }
    let device = format!("/dev/disk/by-uuid/{}", folder.filesystem);
    let kind = Tool::new("blkid")
        .args(["--output", "value", "--match-tag", "TYPE"])
        .arg(&device)
        .output()?;
    let top = if kind.trim() == "btrfs" {
        "subvolid=5"
    } else {
        ""
    };
    let opened = Opened::mount(&device, top, &scratch.join("top"))?;
    remove_beneath(&opened.0, &folder.folder)
}
