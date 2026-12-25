//! Drives on disk: copies that share their data until either side changes
//! it, folders whose files skip copy-on-write, and how much space they take.

use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::Path;

use anyhow::{Context, Result};
use rustix::fs::{IFlags, ioctl_ficlone, ioctl_getflags, ioctl_setflags};

/// Makes a folder whose new files skip copy-on-write, as drive images should
/// on Btrfs: their blocks change in place and stay contiguous.
pub fn drive_folder(folder: &Path) -> Result<()> {
    fs::create_dir_all(folder).with_context(|| format!("making {}", folder.display()))?;
    let file = fs::File::open(folder)?;
    if let Ok(flags) = ioctl_getflags(&file) {
        let _ = ioctl_setflags(&file, flags | IFlags::NOCOW);
    }
    Ok(())
}

/// Copies a file by sharing its blocks, which takes no time and no space
/// until one of them changes; refused on file systems that can't.
pub fn clone(from: &Path, to: &Path) -> Result<()> {
    let source = fs::File::open(from).with_context(|| format!("reading {}", from.display()))?;
    let partial = to.with_extension("partial");
    let target = fs::File::create(&partial)?;
    ioctl_ficlone(&target, &source).with_context(|| {
        format!(
            "{} can't be copied in place; machines need Btrfs or XFS",
            from.display()
        )
    })?;
    target.set_permissions(source.metadata()?.permissions())?;
    fs::rename(&partial, to)?;
    Ok(())
}

/// Clones every file of a folder into another, keeping its layout.
pub fn clone_tree(from: &Path, to: &Path) -> Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            clone_tree(&entry.path(), &target)?;
        } else {
            clone(&entry.path(), &target)?;
        }
    }
    Ok(())
}

/// The space a folder's files take on disk, shared blocks counted once per file.
pub fn used(folder: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(folder) else {
        return 0;
    };
    entries
        .filter_map(Result::ok)
        .map(|entry| match entry.metadata() {
            Ok(metadata) if metadata.is_dir() => used(&entry.path()),
            Ok(metadata) => metadata.blocks() * 512,
            Err(_) => 0,
        })
        .sum()
}

/// Puts what was added to, renamed in and removed from a folder on the disk
/// now, so it still holds after a power cut.
pub fn sync(folder: &Path) -> Result<()> {
    fs::File::open(folder)
        .and_then(|folder| folder.sync_all())
        .with_context(|| format!("writing {}", folder.display()))
}

pub fn remove(path: &Path) -> Result<()> {
    match fs::remove_dir_all(path) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
            Err(error).with_context(|| format!("removing {}", path.display()))
        }
        _ => Ok(()),
    }
}

pub fn remove_file(path: &Path) -> Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
            Err(error).with_context(|| format!("removing {}", path.display()))
        }
        _ => Ok(()),
    }
}
