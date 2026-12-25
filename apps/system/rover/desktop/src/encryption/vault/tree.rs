//! Copying a folder into or out of a vault, and checking the copy holds the
//! same files, read back from the vault rather than from memory.

use std::fs::{self, File, OpenOptions};
use std::io;
use std::os::unix::fs::{OpenOptionsExt, symlink};
use std::path::Path;

use luft_files::data;
use walkdir::WalkDir;

use crate::encryption::files::same;
use crate::files::operations::Progress;

pub struct Size {
    pub bytes: u64,
    pub items: usize,
}

pub fn measure(root: &Path) -> Size {
    WalkDir::new(root).min_depth(1).into_iter().flatten().fold(
        Size { bytes: 0, items: 0 },
        |size, entry| Size {
            bytes: size.bytes
                + entry
                    .metadata()
                    .ok()
                    .filter(|metadata| metadata.is_file())
                    .map_or(0, |metadata| metadata.len()),
            items: size.items + 1,
        },
    )
}

/// Whether `root` holds only files, folders and links on its own drive, which
/// is all a vault takes. Anything mounted inside, or a device, socket or pipe,
/// would be left out of the vault and then lost with the folder.
pub fn only_plain(root: &Path) -> io::Result<bool> {
    use std::os::unix::fs::MetadataExt;
    use walkdir::os::unix::MetadataExt as _;
    let device = fs::symlink_metadata(root)?.dev();
    for entry in WalkDir::new(root).min_depth(1) {
        let entry = entry?;
        let kind = entry.file_type();
        let plain = kind.is_file() || kind.is_symlink() || kind.is_dir();
        if !plain || entry.metadata()?.dev() != device {
            return Ok(false);
        }
    }
    Ok(true)
}

/// Copies what `from` holds into the empty folder `to`, keeping modes and
/// modification times, and links as links.
pub fn copy(from: &Path, to: &Path, progress: &Progress) -> io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    use walkdir::os::unix::PermissionsExt as _;
    let mut folders = Vec::new();
    for entry in WalkDir::new(from).min_depth(1) {
        let entry = entry?;
        progress.guard()?;
        let target = to.join(entry.path().strip_prefix(from).map_err(io::Error::other)?);
        let metadata = entry.metadata()?;
        let kind = entry.file_type();
        if kind.is_dir() {
            fs::create_dir(&target)?;
            folders.push((target, metadata));
        } else if kind.is_symlink() {
            symlink(fs::read_link(entry.path())?, &target)?;
        } else if kind.is_file() {
            let written = OpenOptions::new()
                .write(true)
                .create_new(true)
                .mode(0o600)
                .open(&target)?;
            let source = File::open(entry.path())?;
            data::contents(&source, &written, metadata.len(), |bytes| {
                progress.add(bytes)
            })?;
            written.set_permissions(fs::Permissions::from_mode(metadata.permissions().mode()))?;
            written.set_modified(metadata.modified()?)?;
            written.sync_all()?;
        }
        progress.item(entry.path());
    }
    for (folder, metadata) in folders.into_iter().rev() {
        fs::set_permissions(
            &folder,
            fs::Permissions::from_mode(metadata.permissions().mode()),
        )?;
        File::open(&folder)?.set_modified(metadata.modified()?)?;
    }
    Ok(())
}

/// Whether every file, folder and link in `from` is in `to` with the same
/// contents.
pub fn holds_the_same(from: &Path, to: &Path, progress: &Progress) -> io::Result<()> {
    for entry in WalkDir::new(from).min_depth(1) {
        let entry = entry?;
        let copied = to.join(entry.path().strip_prefix(from).map_err(io::Error::other)?);
        let kind = entry.file_type();
        if kind.is_dir() {
            if !fs::symlink_metadata(&copied)?.is_dir() {
                return Err(io::ErrorKind::InvalidData.into());
            }
        } else if kind.is_symlink() {
            if fs::read_link(entry.path())? != fs::read_link(&copied)? {
                return Err(io::ErrorKind::InvalidData.into());
            }
        } else if kind.is_file() {
            same(
                progress.guarded(File::open(entry.path())?),
                File::open(&copied)?,
            )?;
        }
    }
    Ok(())
}
