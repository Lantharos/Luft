use std::ffi::{CString, OsStr};
use std::fs::{File, Metadata, OpenOptions};
use std::io::ErrorKind;
use std::os::fd::AsRawFd;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{FileExt, MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::fs::{IFlags, XattrFlags, lgetxattr, llistxattr, lremovexattr, lsetxattr};
use rustix::io::Errno;

use super::batch::Target;
use super::clones::Piece;
use super::verity;
use crate::system::host::command::Tool;

const INHERITED: IFlags = IFlags::NOCOW.union(IFlags::COMPRESSED);
/// What would keep the rest from being copied, or from being copied quickly.
const LATE: IFlags = IFlags::IMMUTABLE
    .union(IFlags::APPEND)
    .union(IFlags::SYNC)
    .union(IFlags::DIRSYNC);
const KEPT: IFlags = INHERITED
    .union(LATE)
    .union(IFlags::NOATIME)
    .union(IFlags::NODUMP);
const PASSED_ON: [&str; 2] = ["system.posix_acl_default", "btrfs.compression"];
const SUBVOLUME_ROOT: u64 = 256;
const PLACEHOLDER: u64 = 2;
pub(super) const LARGEST_ATTRIBUTE: usize = 64 << 10;
const CLONE_RANGE: libc::c_ulong = 0x4020_940D;

#[repr(C)]
struct CloneRange {
    source: i64,
    from: u64,
    length: u64,
    to: u64,
}

/// The attributes a copy keeps. Btrfs sets others itself, such as the one for data that
/// doesn't compress.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) struct Flags(IFlags);

/// Whether this is the empty folder a snapshot has in place of a subvolume. It's made up each
/// time it's looked at, with the current time and nothing that answers for its attributes.
pub(super) fn is_placeholder(meta: &Metadata) -> bool {
    meta.is_dir() && meta.ino() == PLACEHOLDER
}

fn attributes(file: &File) -> Result<IFlags> {
    match rustix::fs::ioctl_getflags(file) {
        Err(Errno::NOTTY) => Ok(IFlags::empty()),
        flags => Ok(flags?),
    }
}

impl Flags {
    pub fn of(file: &File) -> Result<Self> {
        let flags = attributes(file)?;
        Ok(Self(IFlags::from_bits_retain(
            flags.bits() & (KEPT.bits() | verity::FLAG),
        )))
    }

    pub fn nocow(self) -> bool {
        self.0.contains(IFlags::NOCOW)
    }

    pub fn verity(self) -> bool {
        self.0.bits() & verity::FLAG != 0
    }

    pub fn late(self) -> bool {
        self.0.intersects(LATE)
    }

    /// What Btrfs gives a new entry of a folder with these attributes.
    pub fn inherited(self) -> Self {
        Self(self.0 & INHERITED)
    }

    fn early(self) -> Self {
        Self(self.0 & (KEPT - LATE))
    }

    /// Gives a new or empty `file` what has to be there before its data, unless it `inherited` it.
    pub fn begin(self, file: &File, inherited: Self) -> Result<()> {
        if self.early() != inherited {
            rustix::fs::ioctl_setflags(file, self.early().0)?;
        }
        Ok(())
    }

    pub fn begin_dir(self, path: &Path) -> Result<()> {
        let folder = File::open(path)?;
        self.begin(&folder, Self::of(&folder)?)
            .with_context(|| format!("The attributes of {} couldn't be kept", path.display()))
    }

    pub fn add_late(self, path: &Path) -> Result<()> {
        let file = File::open(path)?;
        rustix::fs::ioctl_setflags(&file, changeable(&file)? | self.0 & LATE)
            .with_context(|| format!("The attributes of {} couldn't be kept", path.display()))
    }
}

fn changeable(file: &File) -> Result<IFlags> {
    let flags = attributes(file)?;
    Ok(IFlags::from_bits_retain(flags.bits() & !verity::FLAG))
}

fn c_path(path: &Path) -> Result<CString> {
    Ok(CString::new(path.as_os_str().as_bytes())?)
}

fn checked(result: libc::c_int, what: &str, path: &Path) -> Result<()> {
    if result == 0 {
        return Ok(());
    }
    Err(std::io::Error::last_os_error()).with_context(|| format!("{what} {}", path.display()))
}

pub(super) fn unlock(path: &Path) -> Result<()> {
    let file = OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)?;
    let flags = changeable(&file)?;
    if flags.intersects(LATE) {
        rustix::fs::ioctl_setflags(&file, flags - LATE)?;
    }
    Ok(())
}

fn remove(path: &Path) -> Result<()> {
    if path.symlink_metadata()?.is_file() {
        unlock(path)?;
    }
    std::fs::remove_file(path).with_context(|| format!("{} couldn't be replaced", path.display()))
}

/// A copy gets its times last, once its data is safe, so one that has them is finished.
pub(super) fn state(meta: &Metadata, target: &Path) -> Result<Target> {
    let existing = match target.symlink_metadata() {
        Ok(existing) => existing,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Target::Absent),
        Err(error) => return Err(error.into()),
    };
    let finished = existing.file_type() == meta.file_type()
        && existing.len() == meta.len()
        && existing.mtime() == meta.mtime()
        && existing.mtime_nsec() == meta.mtime_nsec()
        && existing.mode() == meta.mode()
        && existing.uid() == meta.uid()
        && existing.gid() == meta.gid();
    Ok(if finished {
        Target::Finished
    } else {
        Target::Unfinished
    })
}

pub(super) fn create(to: &Path, replace: bool) -> Result<File> {
    if replace {
        remove(to)?;
    }
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(to)
        .with_context(|| format!("{} couldn't be made", to.display()))
}

pub(super) fn copy_pieces(
    from: &File,
    to: &File,
    pieces: &[Piece],
    buffer: &mut [u8],
) -> Result<()> {
    for piece in pieces.iter().filter(|piece| piece.cloned.is_none()) {
        let mut at = piece.at;
        let end = piece.at + piece.length;
        while at < end {
            let length = ((end - at) as usize).min(buffer.len());
            let read = from.read_at(&mut buffer[..length], at)?;
            ensure!(read > 0, "Unexpected end of file while copying");
            to.write_all_at(&buffer[..read], at)?;
            at += read as u64;
        }
    }
    Ok(())
}

pub(super) fn clone_pieces(to: &Path, pieces: &[Piece], size: u64) -> Result<()> {
    let target = OpenOptions::new().write(true).open(to)?;
    for piece in pieces {
        let Some((from, at)) = &piece.cloned else {
            continue;
        };
        let source = File::open(from)?;
        let range = CloneRange {
            source: source.as_raw_fd().into(),
            from: *at,
            length: piece.length,
            to: piece.at,
        };
        checked(
            unsafe { libc::ioctl(target.as_raw_fd(), CLONE_RANGE as _, &raw const range) },
            "Couldn't share the data of",
            from,
        )?;
    }
    Ok(target.set_len(size)?)
}

pub(super) fn make_dir(to: &Path, subvolume: bool) -> Result<()> {
    if subvolume {
        return Tool::new("btrfs")
            .args(["subvolume", "create"])
            .arg(to)
            .status();
    }
    std::fs::create_dir(to).with_context(|| format!("{} couldn't be made", to.display()))
}

/// Makes sure that entries can be added to a folder and removed from it.
pub(super) fn open_dir(folder: &Path) -> Result<()> {
    let meta = folder.symlink_metadata()?;
    ensure!(
        meta.is_dir(),
        "Expected a directory at {}",
        folder.display()
    );
    if meta.ino() == SUBVOLUME_ROOT && read_only(folder) {
        set_read_only(folder, false)?;
    }
    unlock(folder)
}

/// Prepares a folder of an interrupted copy for the rest, which would otherwise get attributes
/// from it that the source doesn't have.
pub(super) fn reopen_dir(to: &Path) -> Result<()> {
    open_dir(to)?;
    for name in PASSED_ON {
        match lremovexattr(to, name) {
            Ok(()) | Err(Errno::NODATA | Errno::OPNOTSUPP) => {}
            Err(error) => return Err(error.into()),
        }
    }
    Ok(())
}

pub(super) fn children(folder: &Path) -> Result<Vec<PathBuf>> {
    std::fs::read_dir(folder)
        .with_context(|| format!("{} couldn't be read", folder.display()))?
        .map(|entry| Ok(entry?.path()))
        .collect()
}

pub(super) fn is_subvolume(meta: &Metadata, parent: u64) -> bool {
    meta.is_dir() && meta.ino() == SUBVOLUME_ROOT && meta.dev() != parent
}

pub(super) fn read_only(subvolume: &Path) -> bool {
    Tool::new("btrfs")
        .args(["property", "get", "-ts"])
        .arg(subvolume)
        .arg("ro")
        .output()
        .is_ok_and(|value| value.trim() == "ro=true")
}

pub(super) fn set_read_only(subvolume: &Path, read_only: bool) -> Result<()> {
    Tool::new("btrfs")
        .args(["property", "set", "-f", "-ts"])
        .arg(subvolume)
        .args(["ro", if read_only { "true" } else { "false" }])
        .status()
}

pub(super) fn make_other(from: &Path, to: &Path, meta: &Metadata, replace: bool) -> Result<()> {
    if replace {
        remove(to)?;
    }
    if meta.is_symlink() {
        return std::os::unix::fs::symlink(std::fs::read_link(from)?, to)
            .with_context(|| format!("{} couldn't be made", to.display()));
    }
    let path = c_path(to)?;
    checked(
        unsafe { libc::mknod(path.as_ptr(), meta.mode(), meta.rdev()) },
        "Couldn't make",
        to,
    )
}

pub(super) fn hard_link(existing: &Path, to: &Path, replace: bool) -> Result<()> {
    if replace {
        let (first, other) = (existing.symlink_metadata()?, to.symlink_metadata()?);
        if first.ino() == other.ino() && first.dev() == other.dev() {
            return Ok(());
        }
        remove(to)?;
    }
    std::fs::hard_link(existing, to).with_context(|| format!("{} couldn't be linked", to.display()))
}

pub(super) struct Attributes {
    names: Vec<u8>,
    value: Vec<u8>,
}

impl Default for Attributes {
    fn default() -> Self {
        Self {
            names: vec![0; LARGEST_ATTRIBUTE],
            value: vec![0; LARGEST_ATTRIBUTE],
        }
    }
}

impl Attributes {
    fn copy(&mut self, from: &Path, to: &Path) -> Result<()> {
        let length = llistxattr(from, self.names.as_mut_slice())?;
        for name in self.names[..length]
            .split(|byte| *byte == 0)
            .filter(|name| !name.is_empty())
        {
            let name = OsStr::from_bytes(name);
            let length = lgetxattr(from, name, self.value.as_mut_slice())?;
            lsetxattr(to, name, &self.value[..length], XattrFlags::empty()).with_context(|| {
                format!(
                    "Couldn't keep the extended attributes of {}",
                    from.display()
                )
            })?;
        }
        Ok(())
    }

    /// Everything about `to` but its times, which say that it's complete.
    pub fn keep(&mut self, from: &Path, to: &Path, meta: &Metadata) -> Result<()> {
        let path = c_path(to)?;
        checked(
            unsafe { libc::lchown(path.as_ptr(), meta.uid(), meta.gid()) },
            "Couldn't keep the owner of",
            to,
        )?;
        if !meta.is_symlink() {
            checked(
                unsafe { libc::chmod(path.as_ptr(), meta.mode() & 0o7777) },
                "Couldn't keep the permissions of",
                to,
            )?;
        }
        self.copy(from, to)
    }
}

pub(super) fn keep_times(to: &Path, meta: &Metadata) -> Result<()> {
    let path = c_path(to)?;
    let times = [
        libc::timespec {
            tv_sec: meta.atime(),
            tv_nsec: meta.atime_nsec(),
        },
        libc::timespec {
            tv_sec: meta.mtime(),
            tv_nsec: meta.mtime_nsec(),
        },
    ];
    checked(
        unsafe {
            libc::utimensat(
                libc::AT_FDCWD,
                path.as_ptr(),
                times.as_ptr(),
                libc::AT_SYMLINK_NOFOLLOW,
            )
        },
        "Couldn't keep the times of",
        to,
    )
}
