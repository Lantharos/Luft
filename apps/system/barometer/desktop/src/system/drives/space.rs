use std::collections::{HashMap, HashSet};
use std::ffi::CString;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;
use specta::Type;

use super::btrfs;

#[derive(Serialize, Clone, Default, Type)]
#[serde(rename_all = "camelCase")]
pub struct DriveSpace {
    used: u64,
    size: u64,
    mounts: Vec<String>,
    metadata_full: bool,
}

impl DriveSpace {
    pub fn measure(devices: &HashSet<String>, mounts: &HashMap<String, Vec<Mount>>) -> Self {
        let mut space = Self {
            metadata_full: btrfs::metadata_full(devices),
            ..Self::default()
        };
        for points in devices.iter().filter_map(|device| mounts.get(device)) {
            if let Some((used, size)) = points
                .iter()
                .find_map(|mount| filesystem_usage(&mount.point))
            {
                space.used += used;
                space.size += size;
            }
            let whole = points.iter().any(|mount| mount.whole);
            space.mounts.extend(
                points
                    .iter()
                    .filter(|mount| mount.whole || !whole)
                    .map(|mount| mount.point.to_string_lossy().into_owned()),
            );
        }
        space.mounts.sort_by_key(|mount| mount.len());
        space
    }
}

pub struct Mount {
    point: PathBuf,
    /// Shows the filesystem from its top instead of one folder in it.
    whole: bool,
}

pub fn mounted_filesystems() -> HashMap<String, Vec<Mount>> {
    let text = fs::read_to_string("/proc/self/mountinfo").unwrap_or_default();
    let mut mounts: HashMap<String, Vec<Mount>> = HashMap::new();
    for line in text.lines() {
        let Some((head, tail)) = line.split_once(" - ") else {
            continue;
        };
        let mut place = head.split(' ').skip(3);
        let (Some(root), Some(point), Some(source)) =
            (place.next(), place.next(), tail.split(' ').nth(1))
        else {
            continue;
        };
        if !source.starts_with("/dev/") {
            continue;
        }
        let device = fs::canonicalize(source).unwrap_or_else(|_| PathBuf::from(source));
        let Some(name) = device.file_name() else {
            continue;
        };
        mounts
            .entry(name.to_string_lossy().into_owned())
            .or_default()
            .push(Mount {
                point: PathBuf::from(unescape_mount(point)),
                whole: root == "/",
            });
    }
    mounts
}

fn unescape_mount(point: &str) -> String {
    point
        .replace("\\040", " ")
        .replace("\\011", "\t")
        .replace("\\012", "\n")
        .replace("\\134", "\\")
}

fn filesystem_usage(point: &Path) -> Option<(u64, u64)> {
    let path = CString::new(point.as_os_str().as_encoded_bytes()).ok()?;
    let mut stat: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(path.as_ptr(), &mut stat) } != 0 {
        return None;
    }
    let block = stat.f_frsize as u64;
    let size = stat.f_blocks as u64 * block;
    Some((size - stat.f_bfree as u64 * block, size))
}
