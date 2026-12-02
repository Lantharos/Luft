use std::fs;
use std::path::{Path, PathBuf};

const MOUNTS: &str = "/proc/self/mountinfo";
const BLOCK: &str = "block";
const HOLDERS: &str = "holders";
const DEPTH: usize = 8;

/// The disks under a part of a USB device, such as `.../host0/target0:0:0/0:0:0:0/block/sda`.
fn disks(folder: &Path, depth: usize) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(folder) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .flat_map(|entry| {
            let path = entry.path();
            if entry.file_name() == BLOCK {
                fs::read_dir(&path)
                    .into_iter()
                    .flatten()
                    .flatten()
                    .map(|disk| disk.path())
                    .collect()
            } else if depth > 0 {
                disks(&path, depth - 1)
            } else {
                Vec::new()
            }
        })
        .collect()
}

/// The disk and each of its partitions, as sysfs folders.
fn disk_and_partitions(disk: &Path) -> Vec<PathBuf> {
    let name = disk.file_name().unwrap_or_default().to_string_lossy();
    let mut parts: Vec<PathBuf> = fs::read_dir(disk)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .starts_with(name.as_ref())
        })
        .map(|entry| entry.path())
        .collect();
    parts.push(disk.to_owned());
    parts
}

/// The kernel names of the block devices filesystems are mounted from, such as `sda3`.
fn mounted() -> Vec<String> {
    fs::read_to_string(MOUNTS)
        .unwrap_or_default()
        .lines()
        .filter_map(|line| line.split_once(" - ")?.1.split(' ').nth(1))
        .filter_map(|source| {
            Some(
                Path::new(source)
                    .file_name()?
                    .to_string_lossy()
                    .into_owned(),
            )
        })
        .collect()
}

fn held(part: &Path) -> bool {
    fs::read_dir(part.join(HOLDERS)).is_ok_and(|mut holders| holders.next().is_some())
}

/// Whether a disk under the part at `folder` is in use: a partition of it is mounted, or opened
/// by something like an encrypted volume, as the drive the system runs from is.
pub fn in_use(folder: &Path) -> bool {
    let mounted = mounted();
    disks(folder, DEPTH)
        .iter()
        .flat_map(|disk| disk_and_partitions(disk))
        .any(|part| {
            held(&part)
                || part
                    .file_name()
                    .is_some_and(|name| mounted.iter().any(|source| source.as_str() == name))
        })
}
