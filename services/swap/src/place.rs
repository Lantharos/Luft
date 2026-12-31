use std::fs::{self, File};
use std::io;
use std::os::unix::fs::{FileTypeExt, MetadataExt};
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Result, bail};
use rustix::fs::{StatFs, fstatfs, major, minor};

use crate::plan::Drive;
use crate::zram;

pub const DIRECTORY: &str = "/var/swap";
const BTRFS_MAGIC: i64 = 0x9123_683e;
const SYSFS_BLOCK: &str = "/sys/dev/block";
const RESTORECON: &str = "/usr/sbin/restorecon";
const MODPROBE: &str = "/usr/sbin/modprobe";

pub fn is_btrfs(directory: &Path) -> io::Result<bool> {
    Ok(statfs(directory)?.f_type as i64 == BTRFS_MAGIC)
}

fn statfs(path: &Path) -> io::Result<StatFs> {
    Ok(fstatfs(File::open(path)?)?)
}

pub fn drive(directory: &Path) -> io::Result<Drive> {
    let stats = statfs(directory)?;
    let block = stats.f_frsize as u64;
    Ok(Drive {
        size: stats.f_blocks * block,
        free: stats.f_bavail * block,
    })
}

pub fn prepare(directory: &Path) -> Result<()> {
    if !encrypted(directory)? {
        if !Command::new(MODPROBE).arg("zram").status()?.success() {
            bail!("modprobe couldn't load zram");
        }
        return zram::start(crate::system::memory()?.total);
    }
    let labelled = Command::new(RESTORECON).arg("-R").arg(directory).status()?;
    if !labelled.success() {
        bail!("restorecon couldn't label {}", directory.display());
    }
    Ok(())
}

pub fn encrypted(path: &Path) -> Result<bool> {
    let mounts = fs::read_to_string("/proc/self/mountinfo")?;
    let Some(source) = mount_source(&mounts, path) else {
        return Ok(false);
    };
    let Ok(device) = fs::metadata(source) else {
        return Ok(false);
    };
    if !device.file_type().is_block_device() {
        return Ok(false);
    }
    let block =
        Path::new(SYSFS_BLOCK).join(format!("{}:{}", major(device.rdev()), minor(device.rdev())));
    Ok(through_encryption(&fs::canonicalize(block)?))
}

fn mount_source<'a>(mounts: &'a str, path: &Path) -> Option<&'a str> {
    mounts
        .lines()
        .filter_map(|line| {
            let (mount, filesystem) = line.split_once(" - ")?;
            let point = Path::new(mount.split_whitespace().nth(4)?);
            let source = filesystem.split_whitespace().nth(1)?;
            path.starts_with(point)
                .then_some((point.as_os_str().len(), source))
        })
        .max_by_key(|(depth, _)| *depth)
        .map(|(_, source)| source)
}

fn through_encryption(device: &Path) -> bool {
    if fs::read_to_string(device.join("dm/uuid")).is_ok_and(|uuid| uuid.starts_with("CRYPT-")) {
        return true;
    }
    if device.join("partition").exists() {
        return device.parent().is_some_and(through_encryption);
    }
    let lower: Vec<PathBuf> = fs::read_dir(device.join("slaves"))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| fs::canonicalize(entry.path()).ok())
        .collect();
    !lower.is_empty() && lower.iter().all(|device| through_encryption(device))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn device(root: &Path, name: &str, uuid: Option<&str>, below: &[&Path]) -> PathBuf {
        let path = root.join(name);
        fs::create_dir_all(path.join("slaves")).unwrap();
        if let Some(uuid) = uuid {
            fs::create_dir_all(path.join("dm")).unwrap();
            fs::write(path.join("dm/uuid"), uuid).unwrap();
        }
        for (index, lower) in below.iter().enumerate() {
            std::os::unix::fs::symlink(lower, path.join("slaves").join(index.to_string())).unwrap();
        }
        path
    }

    fn partition(disk: &Path, name: &str) -> PathBuf {
        let path = disk.join(name);
        fs::create_dir_all(&path).unwrap();
        fs::write(path.join("partition"), "3").unwrap();
        path
    }

    #[test]
    fn finds_the_mount_that_holds_a_path() {
        let mounts = "29 1 0:26 / / ro shared:1 - overlay composefs ro\n\
                      45 29 0:35 /state/os/default/var /var rw shared:5 - btrfs /dev/nvme0n1p3 rw\n\
                      50 45 0:40 / /var/tmp rw shared:6 - tmpfs tmpfs rw\n";
        assert_eq!(
            mount_source(mounts, Path::new("/var/swap")),
            Some("/dev/nvme0n1p3")
        );
        assert_eq!(
            mount_source(mounts, Path::new("/var/tmp/swap")),
            Some("tmpfs")
        );
        assert_eq!(mount_source(mounts, Path::new("/usr")), Some("composefs"));
    }

    #[test]
    fn swaps_only_through_encryption() {
        let root = tempfile::tempdir().unwrap();
        let disk = device(root.path(), "nvme0n1", None, &[]);
        let plain = partition(&disk, "nvme0n1p3");
        let unlocked = device(
            root.path(),
            "dm-0",
            Some("CRYPT-LUKS2-1234-root"),
            &[&plain],
        );
        let volume = device(root.path(), "dm-1", Some("LVM-abcd"), &[&unlocked]);
        let bare_volume = device(root.path(), "dm-2", Some("LVM-efgh"), &[&plain]);

        assert!(through_encryption(&unlocked));
        assert!(through_encryption(&volume));
        assert!(!through_encryption(&plain));
        assert!(!through_encryption(&bare_volume));
        assert!(!through_encryption(&disk));
    }
}
