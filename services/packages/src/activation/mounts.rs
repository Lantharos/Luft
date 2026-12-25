use std::collections::BTreeSet;
use std::ffi::OsString;
use std::fs::{self, File};
use std::os::fd::OwnedFd;
use std::os::unix::ffi::OsStringExt;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use rustix::fs::CWD;
use rustix::mount::{
    FsMountFlags, FsOpenFlags, MountAttrFlags, MountFlags, MoveMountFlags, OpenTreeFlags,
    UnmountFlags, fsconfig_create, fsconfig_set_fd, fsconfig_set_flag, fsconfig_set_string,
    fsmount, fsopen, mount_bind, mount_remount, move_mount, open_tree, unmount,
};

use crate::state::NAME;

/// A line of /proc/self/mountinfo.
#[derive(Debug, PartialEq, Eq)]
pub struct Mount {
    /// The folder of the file system that's mounted.
    pub root: PathBuf,
    pub target: PathBuf,
    pub kind: String,
    pub source: String,
}

fn decoded(field: &str) -> PathBuf {
    let bytes = field.as_bytes();
    let mut path = Vec::with_capacity(bytes.len());
    let mut rest = bytes;
    while let Some((first, after)) = rest.split_first() {
        let octal = after
            .get(..3)
            .filter(|_| *first == b'\\')
            .and_then(|digits| std::str::from_utf8(digits).ok())
            .and_then(|digits| u8::from_str_radix(digits, 8).ok());
        path.push(octal.unwrap_or(*first));
        rest = if octal.is_some() { &after[3..] } else { after };
    }
    OsString::from_vec(path).into()
}

fn parse(line: &str) -> Option<Mount> {
    let (before, after) = line.split_once(" - ")?;
    let mut before = before.split(' ').skip(3);
    let mut after = after.split(' ');
    Some(Mount {
        root: decoded(before.next()?),
        target: decoded(before.next()?),
        kind: after.next()?.to_owned(),
        source: after.next()?.to_owned(),
    })
}

/// Everything that's mounted, the latest last.
pub fn all() -> Result<Vec<Mount>> {
    Ok(fs::read_to_string("/proc/self/mountinfo")
        .context("Reading what's mounted")?
        .lines()
        .filter_map(parse)
        .collect())
}

/// Shows `source` at `target`, for reading only.
pub fn cover(source: &Path, target: &Path) -> Result<()> {
    let flags = MountFlags::BIND | MountFlags::RDONLY | MountFlags::NOSUID | MountFlags::NODEV;
    mount_bind(source, target)
        .and_then(|()| mount_remount(target, flags, ""))
        .with_context(|| format!("Mounting {} over {}", source.display(), target.display()))
}

/// What's mounted in a folder, which a mount over the folder would hide.
pub struct Inside(Vec<(PathBuf, OwnedFd)>);

impl Inside {
    pub fn of(folder: &Path) -> Result<Self> {
        let targets: BTreeSet<PathBuf> = all()?
            .into_iter()
            .map(|mount| mount.target)
            .filter(|target| target.starts_with(folder) && target != folder)
            .collect();
        let flags = OpenTreeFlags::OPEN_TREE_CLONE | OpenTreeFlags::OPEN_TREE_CLOEXEC;
        targets
            .into_iter()
            .map(|target| {
                let mount = open_tree(CWD, &target, flags)
                    .with_context(|| format!("Opening {}", target.display()))?;
                Ok((target, mount))
            })
            .collect::<Result<_>>()
            .map(Self)
    }

    /// Mounts it all there again, on what the folder shows now.
    pub fn keep(self) -> Result<()> {
        for (target, mount) in self.0 {
            move_mount(
                mount,
                "",
                CWD,
                &target,
                MoveMountFlags::MOVE_MOUNT_F_EMPTY_PATH,
            )
            .with_context(|| format!("Mounting {} again", target.display()))?;
        }
        Ok(())
    }
}

fn finished(filesystem: &OwnedFd) -> rustix::io::Result<OwnedFd> {
    fsconfig_create(filesystem)?;
    fsmount(
        filesystem,
        FsMountFlags::FSMOUNT_CLOEXEC,
        MountAttrFlags::MOUNT_ATTR_RDONLY
            | MountAttrFlags::MOUNT_ATTR_NOSUID
            | MountAttrFlags::MOUNT_ATTR_NODEV,
    )
}

/// Mounts the build of an `image` at `target`, whose files hold what's in the folder of
/// `objects`. The image is read as it is, without a loop device.
pub fn build(image: &Path, objects: &Path, target: &Path) -> Result<()> {
    let names = fsopen("erofs", FsOpenFlags::FSOPEN_CLOEXEC)?;
    fsconfig_set_string(&names, "source", image)?;
    fsconfig_set_flag(&names, "ro")?;
    let names = finished(&names).with_context(|| format!("Mounting {}", image.display()))?;
    let whole = fsopen("overlay", FsOpenFlags::FSOPEN_CLOEXEC)?;
    fsconfig_set_string(&whole, "source", NAME)?;
    fsconfig_set_string(&whole, "metacopy", "on")?;
    fsconfig_set_string(&whole, "redirect_dir", "on")?;
    fsconfig_set_fd(&whole, "lowerdir+", &names)?;
    fsconfig_set_fd(&whole, "datadir+", File::open(objects)?)?;
    finished(&whole)
        .and_then(|mount| {
            move_mount(
                mount,
                "",
                CWD,
                target,
                MoveMountFlags::MOVE_MOUNT_F_EMPTY_PATH,
            )
        })
        .with_context(|| format!("Mounting the files of {}", image.display()))
}

/// Takes a mount away for everything that opens it from now on.
pub fn detach(target: &Path) -> Result<()> {
    unmount(target, UnmountFlags::DETACH)
        .with_context(|| format!("Unmounting {}", target.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_is_mounted_where() {
        let line = "91 29 0:27 /luft/etc/cron.d /etc/a\\040b rw,nosuid shared:15 master:2 - tmpfs tmpfs rw,size=5k";
        assert_eq!(
            parse(line),
            Some(Mount {
                root: "/luft/etc/cron.d".into(),
                target: "/etc/a b".into(),
                kind: "tmpfs".to_owned(),
                source: "tmpfs".to_owned(),
            })
        );
    }
}
