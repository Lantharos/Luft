use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

use super::esp::Esp;
use super::files::{self, SHIM};
use super::partition::BootPartition;
use super::pe::PeFile;
use crate::system::host::blocks;

pub const FOLDER: &str = "EFI/luft-start";
pub const LOADER: &str = "\\EFI\\luft-start\\shimx64.efi";
const ENTRIES: &str = "loader/entries";
const KERNEL: &str = "linux";
const INITRD: &str = "initrd";
const GRUB_CONFIG: &str = "grub.cfg";
pub const STARTED_WITHOUT_KEY: &str = "luft.started=without-key";
const BOOT_MOUNT_OPTIONS: &str = "umask=0077,x-systemd.automount,x-systemd.idle-timeout=120";

struct Entry {
    sort_key: String,
    image: String,
}

fn parse(text: &str, name: &str) -> Option<Entry> {
    let value = |key: &str| {
        text.lines().find_map(|line| {
            let (found, value) = line.trim().split_once(char::is_whitespace)?;
            (found == key).then(|| value.trim().to_owned())
        })
    };
    Some(Entry {
        sort_key: value("sort-key").unwrap_or_else(|| name.to_owned()),
        image: value("uki").or_else(|| value("efi"))?,
    })
}

fn default_image(boot: &BootPartition) -> Result<PathBuf> {
    let entry = std::fs::read_dir(boot.file(ENTRIES))
        .context("The boot partition has no boot entries.")?
        .flatten()
        .filter_map(|file| {
            let name = file.file_name().to_string_lossy().into_owned();
            parse(&std::fs::read_to_string(file.path()).ok()?, &name)
        })
        .min_by(|a, b| a.sort_key.cmp(&b.sort_key))
        .context("No boot entry starts a startup image.")?;
    Ok(boot.file(entry.image.trim_start_matches('/')))
}

fn mounted_at(uuid: &str, place: &str) -> String {
    format!("systemd.mount-extra=UUID={uuid}:{place}:vfat:{BOOT_MOUNT_OPTIONS}")
}

fn boot_mounts(esp: &Esp, boot: &BootPartition) -> Result<String> {
    let esp_uuid =
        blocks::fs_uuid(&esp.name).context("The EFI system partition has no file system.")?;
    let mut mounts = vec![mounted_at(&boot.uuid, "/boot")];
    if esp_uuid != boot.uuid {
        mounts.push(mounted_at(&esp_uuid, "/efi"));
    }
    Ok(mounts.join(" "))
}

fn grub_config(boot_uuid: &str, system: &str, command_line: &str, mounts: &str) -> String {
    format!(
        "set timeout=0\nsearch --no-floppy --fs-uuid --set=root {boot_uuid}\nlinux /{system}/{KERNEL} {command_line} {mounts} {STARTED_WITHOUT_KEY}\ninitrd /{system}/{INITRD}\nboot\n"
    )
}

/// The folder of an image, named after the image, whose name carries its version's digest.
fn system_folder(image: &Path) -> Result<String> {
    let name = image
        .file_stem()
        .and_then(|name| name.to_str())
        .context("The startup image has no name.")?;
    Ok(format!("{FOLDER}/{name}"))
}

fn remove_other_systems(boot: &BootPartition, system: &Path) {
    for entry in std::fs::read_dir(boot.file(FOLDER))
        .into_iter()
        .flatten()
        .flatten()
    {
        let path = entry.path();
        if path != system && path.is_dir() {
            let _ = std::fs::remove_dir_all(path);
        }
    }
}

pub fn place(esp: &Esp, boot: &BootPartition) -> Result<bool> {
    let path = default_image(boot)?;
    let system = system_folder(&path)?;
    let copied = boot.file(&system);
    let mut image = PeFile::open(&path)?;
    let command_line = String::from_utf8_lossy(&image.section(".cmdline")?)
        .trim_matches(char::from(0))
        .trim()
        .to_owned();
    let loaders = esp.file(FOLDER);
    let mut changed = !copied.is_dir();
    if changed {
        files::write_folder(
            &copied,
            &[
                (KERNEL, &image.section(".linux")?),
                (INITRD, &image.section(".initrd")?),
            ],
        )?;
    }
    changed |= files::place_shim_after(&files::grub()?, &loaders, SHIM)?;
    changed |= files::write_if_changed(
        &loaders.join(GRUB_CONFIG),
        grub_config(&boot.uuid, &system, &command_line, &boot_mounts(esp, boot)?).as_bytes(),
    )?;
    remove_other_systems(boot, &copied);
    Ok(changed)
}

pub fn started_through() -> bool {
    std::fs::read_to_string("/proc/cmdline").is_ok_and(|line| {
        line.split_whitespace()
            .any(|argument| argument == STARTED_WITHOUT_KEY)
    })
}

pub fn remove(esp: &Esp, boot: &BootPartition) {
    let _ = std::fs::remove_dir_all(esp.file(FOLDER));
    let _ = std::fs::remove_dir_all(boot.file(FOLDER));
}
