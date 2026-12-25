use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use super::mount_table::decode_field;

const INCLUDED_FILESYSTEMS: &[&str] = &[
    "ext4",
    "ext3",
    "ext2",
    "btrfs",
    "xfs",
    "ntfs",
    "ntfs3",
    "vfat",
    "exfat",
    "f2fs",
    "zfs",
    "fuseblk",
    "fuse.ntfs-3g",
    "apfs",
];

const SYSTEM_MOUNTS: &[&str] = &[
    "/boot",
    "/efi",
    "/snap",
    "/var/snap",
    "/run",
    "/dev",
    "/proc",
    "/sys",
];

const ROOTS: &[&str] = &["/", "/sysroot"];
const LUFT_STORAGE: &str = "/dev/mapper/luft-machine";
const LUFT_HOMES: &str = "/dev/mapper/luft-home-";

const MOUNTS_FILE: &str = "/proc/self/mounts";
const MOUNTS_OVERRIDE: &str = "LUFT_MOUNTS";

#[derive(Debug, PartialEq)]
pub(super) struct Mount {
    pub device: String,
    pub mount_point: String,
}

/// A mounted drive and the folder it's shown as, which is `/` for the one Luft runs from.
#[derive(Debug, PartialEq)]
pub(super) struct Drive {
    pub mount: Mount,
    pub folder: String,
}

/// The drives to list, each once. Luft's storage for people's files is a part of Luft's own.
pub(super) fn drives() -> Vec<Drive> {
    grouped(visible_mounts())
}

fn grouped(mounts: Vec<Mount>) -> Vec<Drive> {
    let luft = mounts
        .iter()
        .find(|mount| holds_luft(&mount.mount_point))
        .map(|mount| mount.device.clone());
    let mut drives: HashMap<String, Drive> = HashMap::new();
    for mount in mounts {
        if mount.device == LUFT_STORAGE || mount.device.starts_with(LUFT_HOMES) {
            continue;
        }
        let folder = if luft.as_ref() == Some(&mount.device) {
            "/".to_owned()
        } else {
            mount.mount_point.clone()
        };
        if drives
            .get(&mount.device)
            .is_none_or(|current| folder.len() < current.folder.len())
        {
            drives.insert(mount.device.clone(), Drive { mount, folder });
        }
    }
    drives.into_values().collect()
}

pub(super) fn holds_luft(mount_point: &str) -> bool {
    ROOTS.contains(&mount_point)
}

/// The volume that holds only the person's own home, where they have one.
pub(super) fn home_volume(home: &Path) -> Option<Mount> {
    let home = fs::canonicalize(home).ok()?;
    visible_mounts()
        .into_iter()
        .find(|mount| mount.device.starts_with(LUFT_HOMES) && home.starts_with(&mount.mount_point))
}

pub(super) fn mounts_file() -> PathBuf {
    std::env::var_os(MOUNTS_OVERRIDE)
        .map(PathBuf::from)
        .unwrap_or_else(|| MOUNTS_FILE.into())
}

fn visible_mounts() -> Vec<Mount> {
    let Ok(mounts) = fs::read_to_string(mounts_file()) else {
        return Vec::new();
    };
    mounts
        .lines()
        .filter_map(|line| {
            let mut fields = line.split_whitespace();
            let device = fields.next()?;
            let mount_point = decode_field(fields.next()?);
            let fs_type = fields.next()?;
            is_visible(device, &mount_point, fs_type).then(|| Mount {
                device: device.to_string(),
                mount_point,
            })
        })
        .collect()
}

pub(super) fn is_user_media(mount_point: &str) -> bool {
    mount_point.starts_with("/run/media/") || mount_point.starts_with("/media/")
}

fn is_visible(device: &str, mount_point: &str, fs_type: &str) -> bool {
    device.starts_with("/dev/")
        && INCLUDED_FILESYSTEMS
            .iter()
            .any(|included| fs_type.starts_with(included))
        && (is_user_media(mount_point)
            || !SYSTEM_MOUNTS.iter().any(|system| {
                mount_point == *system
                    || mount_point
                        .strip_prefix(system)
                        .is_some_and(|rest| rest.starts_with('/'))
            }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn drives(mounts: &[(&str, &str)]) -> Vec<(String, String)> {
        let mounts = mounts
            .iter()
            .map(|(device, mount_point)| Mount {
                device: (*device).to_owned(),
                mount_point: (*mount_point).to_owned(),
            })
            .collect();
        let mut drives: Vec<_> = grouped(mounts)
            .into_iter()
            .map(|drive| (drive.mount.device, drive.folder))
            .collect();
        drives.sort();
        drives
    }

    #[test]
    fn people_see_luft_as_one_drive_next_to_their_own() {
        let listed = drives(&[
            ("/dev/nvme0n1p3", "/sysroot"),
            ("/dev/nvme0n1p3", "/etc"),
            ("/dev/nvme0n1p3", "/var"),
            ("/dev/mapper/luft-machine", "/var/lib/bluetooth"),
            ("/dev/mapper/luft-home-5f3c", "/var/home/mara"),
            ("/dev/sdb1", "/var/mnt/photos/archive"),
            ("/dev/sdb1", "/var/mnt/photos"),
        ]);
        let expected = [("/dev/nvme0n1p3", "/"), ("/dev/sdb1", "/var/mnt/photos")];
        assert_eq!(
            listed,
            expected.map(|(device, folder)| (device.to_owned(), folder.to_owned()))
        );
    }
}
