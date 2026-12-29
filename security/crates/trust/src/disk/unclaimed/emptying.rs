use std::fs::{self, File};
use std::io::ErrorKind;
use std::os::fd::AsRawFd;
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::fs::{IFlags, ioctl_getflags, ioctl_setflags};
use rustix::io::Errno;

use crate::system::host::command::Tool;

/// What keeps a file or folder from being deleted, or from being deleted quickly.
const HELD: IFlags = IFlags::IMMUTABLE
    .union(IFlags::APPEND)
    .union(IFlags::SYNC)
    .union(IFlags::DIRSYNC);
const VERITY: u32 = 0x0010_0000;
const SUBVOLUME_ROOT: u64 = 256;
const TRIM: libc::c_ulong = 0xC018_5879;
const LONGEST_NAME: usize = 255;
/// A path with a name after it still has to fit, along with the byte that ends it.
const LONGEST: usize = libc::PATH_MAX as usize - LONGEST_NAME - 2;

fn attributes(file: &File) -> Result<IFlags> {
    match ioctl_getflags(file) {
        Err(Errno::NOTTY) => Ok(IFlags::empty()),
        flags => Ok(IFlags::from_bits_retain(flags?.bits() & !VERITY)),
    }
}

fn unlock(path: &Path) -> Result<()> {
    let file = File::options()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)?;
    let flags = attributes(&file)?;
    if flags.intersects(HELD) {
        ioctl_setflags(&file, flags - HELD)?;
    }
    Ok(())
}

fn read_only(subvolume: &Path) -> bool {
    Tool::new("btrfs")
        .args(["property", "get", "-ts"])
        .arg(subvolume)
        .arg("ro")
        .output()
        .is_ok_and(|value| value.trim() == "ro=true")
}

fn unlock_folder(folder: &Path) -> Result<()> {
    let info = folder.symlink_metadata()?;
    ensure!(
        info.is_dir(),
        "Expected a directory at {}",
        folder.display()
    );
    if info.ino() == SUBVOLUME_ROOT && read_only(folder) {
        Tool::new("btrfs")
            .args(["property", "set", "-f", "-ts"])
            .arg(folder)
            .args(["ro", "false"])
            .status()?;
    }
    unlock(folder)
}

/// A path to `folder` that has room for the names in it. When its own is too long, the folder
/// is held open and reached from there.
fn reach(folder: &Path) -> Result<(PathBuf, Option<File>)> {
    if folder.as_os_str().len() <= LONGEST {
        return Ok((folder.to_owned(), None));
    }
    let held = File::options()
        .read(true)
        .custom_flags(libc::O_PATH | libc::O_DIRECTORY | libc::O_NOFOLLOW)
        .open(folder)
        .with_context(|| format!("{} couldn't be opened", folder.display()))?;
    let through = format!("/proc/{}/fd/{}/.", std::process::id(), held.as_raw_fd());
    Ok((through.into(), Some(held)))
}

fn delete(child: &Path) -> Result<()> {
    match fs::remove_file(child) {
        Err(error) if error.kind() == ErrorKind::PermissionDenied => {
            unlock(child)?;
            fs::remove_file(child)
        }
        removed => removed,
    }
    .with_context(|| format!("{} couldn't be deleted", child.display()))
}

fn children(folder: &Path) -> Result<Vec<(PathBuf, bool)>> {
    fs::read_dir(folder)?
        .map(|entry| {
            let entry = entry?;
            Ok((entry.path(), entry.file_type()?.is_dir()))
        })
        .collect()
}

/// Deletes everything in a folder, also what's locked against changes.
pub fn empty(tree: &Path) -> Result<()> {
    let (reached, _held) = reach(tree)?;
    unlock_folder(&reached)?;
    for (child, folder) in children(&reached)? {
        if folder {
            empty(&child)?;
            fs::remove_dir(&child)
                .with_context(|| format!("{} couldn't be deleted", child.display()))?;
        } else {
            delete(&child)?;
        }
    }
    Ok(())
}

/// Tells the drive under a volume which space the volume doesn't use any more.
pub fn give_back(volume: &Path) -> Result<()> {
    let everything = [0, u64::MAX, 0];
    let trimmed = unsafe {
        libc::ioctl(
            File::open(volume)?.as_raw_fd(),
            TRIM as _,
            &raw const everything,
        )
    };
    if trimmed != 0 {
        return Err(std::io::Error::last_os_error()).context("Couldn't free unused space");
    }
    Ok(())
}
