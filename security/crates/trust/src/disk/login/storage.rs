use std::ffi::CStr;
use std::fs::{self, DirBuilder, Permissions};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, PermissionsExt, chown};
use std::path::{Path, PathBuf};

use anyhow::{Result, ensure};

use rustix::fs::{AtFlags, CWD, StatxAttributes, StatxFlags, statx};
use rustix::mount::mount_bind;

use super::home;
use crate::system::host::command::Tool;

const STATE: &str = "/var/lib/luft/system-packages";
const CACHE: &str = "/var/cache/luft/system-packages";

const REPORTS: &str = "/var/lib/crashd";

struct Mount {
    target: &'static str,
    mode: u32,
    group: Option<&'static CStr>,
    placeholders: &'static [&'static str],
    children: &'static [(&'static str, u32)],
}

const fn dir(target: &'static str, mode: u32) -> Mount {
    Mount {
        target,
        mode,
        group: None,
        placeholders: &[],
        children: &[],
    }
}

fn user_uid(name: &CStr) -> Option<u32> {
    let mut pwd = std::mem::MaybeUninit::<libc::passwd>::uninit();
    let mut buf = vec![0u8; 4096];
    let mut result = std::ptr::null_mut();
    let status = unsafe {
        libc::getpwnam_r(
            name.as_ptr(),
            pwd.as_mut_ptr(),
            buf.as_mut_ptr().cast(),
            buf.len(),
            &raw mut result,
        )
    };
    (status == 0 && !result.is_null()).then(|| unsafe { pwd.assume_init() }.pw_uid)
}

fn group_gid(name: &CStr) -> Option<u32> {
    let mut grp = std::mem::MaybeUninit::<libc::group>::uninit();
    let mut buf = vec![0u8; 4096];
    let mut result = std::ptr::null_mut();
    let status = unsafe {
        libc::getgrnam_r(
            name.as_ptr(),
            grp.as_mut_ptr(),
            buf.as_mut_ptr().cast(),
            buf.len(),
            &raw mut result,
        )
    };
    (status == 0 && !result.is_null()).then(|| unsafe { grp.assume_init() }.gr_gid)
}

fn folder(path: &Path, spec: &Mount, backing: bool) -> Result<()> {
    let expected_gid = spec.group.and_then(group_gid);
    let mode = if expected_gid.is_some() {
        spec.mode
    } else {
        spec.mode & !0o020
    };
    if !path.try_exists()? {
        DirBuilder::new().mode(mode).recursive(true).create(path)?;
        if let Some(gid) = expected_gid {
            chown(path, None, Some(gid))?;
        }
        fs::set_permissions(path, Permissions::from_mode(mode))?;
    } else if backing && let Some(gid) = expected_gid {
        let info = path.symlink_metadata()?;
        if info.is_dir() && info.uid() == 0 && (info.gid() != gid || info.mode() & 0o7777 != mode) {
            chown(path, None, Some(gid))?;
            fs::set_permissions(path, Permissions::from_mode(mode))?;
        }
    }
    let info = path.symlink_metadata()?;
    let collector = spec.target == REPORTS
        && info.uid() != 0
        && user_uid(c"luft-crash-reports") == Some(info.uid());
    let group_write_allowed = spec.mode & 0o020 != 0 && expected_gid == Some(info.gid());
    let forbidden_mode = if group_write_allowed { 0o002 } else { 0o022 };
    ensure!(
        info.is_dir()
            && (info.uid() == 0 || collector)
            && info.mode() & forbidden_mode == 0
            && path.canonicalize()? == path,
        "Unsafe machine storage directory"
    );
    Ok(())
}

fn source(target: &str) -> std::path::PathBuf {
    Path::new(home::STATE)
        .join("state/os/default")
        .join(&target[1..])
}

fn attached(target: &str) -> Result<bool> {
    let stat = statx(
        CWD,
        target,
        AtFlags::SYMLINK_NOFOLLOW | AtFlags::NO_AUTOMOUNT,
        StatxFlags::empty(),
    )?;
    ensure!(
        stat.stx_attributes_mask
            .contains(StatxAttributes::MOUNT_ROOT),
        "Cannot identify mount points"
    );
    if !stat.stx_attributes.contains(StatxAttributes::MOUNT_ROOT) {
        return Ok(false);
    }
    let src = source(target).metadata()?;
    let dst = fs::symlink_metadata(target)?;
    ensure!(
        src.dev() == dst.dev() && src.ino() == dst.ino(),
        "Unexpected mount at {target}"
    );
    Ok(true)
}

fn check_empty(path: &Path, spec: &Mount) -> Result<()> {
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let name = entry.file_name();
        let allowed = name
            .to_str()
            .is_some_and(|name| spec.placeholders.contains(&name));
        let entry_path = entry.path();
        let info = entry_path.symlink_metadata()?;
        ensure!(
            allowed
                && info.is_dir()
                && info.uid() == 0
                && fs::read_dir(&entry_path)?.next().is_none(),
            "Expected an empty mount point at {}",
            spec.target
        );
    }
    Ok(())
}

fn prepare_children(spec: &Mount, newly_mounted: bool, labels: &mut Vec<PathBuf>) -> Result<()> {
    let expected_gid = spec.group.and_then(group_gid);
    let root = Path::new(spec.target);
    for &(child, mode) in spec.children {
        let path = root.join(child);
        match path.symlink_metadata() {
            Ok(info) => {
                ensure!(info.is_dir(), "Expected a directory at {}", path.display());
                if newly_mounted {
                    labels.push(path);
                }
                continue;
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => (),
            Err(error) => return Err(error.into()),
        }
        DirBuilder::new().mode(mode).create(&path)?;
        if let Some(gid) = expected_gid {
            chown(&path, None, Some(gid))?;
        }
        fs::set_permissions(&path, Permissions::from_mode(mode))?;
        labels.push(path);
    }
    Ok(())
}

fn attach(spec: &Mount, mounted: &mut Vec<&'static str>, labels: &mut Vec<PathBuf>) -> Result<()> {
    let path = Path::new(spec.target);
    let source = source(spec.target);
    folder(&source, spec, true)?;
    folder(path, spec, false)?;
    let newly_mounted = !attached(spec.target)?;
    if newly_mounted {
        check_empty(path, spec)?;
        mount_bind(&source, path)?;
        mounted.push(spec.target);
        labels.push(path.to_owned());
    }
    prepare_children(spec, newly_mounted, labels)
}

fn attach_all<'a>(mut mounts: impl Iterator<Item = &'a Mount>) -> Result<()> {
    let mut mounted = Vec::new();
    let mut labels = Vec::new();
    let result = mounts
        .try_for_each(|spec| attach(spec, &mut mounted, &mut labels))
        .and_then(|()| super::relabel(&labels));
    if result.is_err() {
        for target in mounted.into_iter().rev() {
            super::unbind(target)?;
        }
    }
    result
}

pub(super) fn check_fingerprints() -> Result<()> {
    ensure!(attached("/var/lib/fprint")?, "Missing private fingerprints");
    Ok(())
}

pub(super) fn attach_fingerprints() -> Result<()> {
    attach_all(std::iter::once(&dir("/var/lib/fprint", 0o700)))
}

const PRIVATE: &[Mount] = &[
    dir(CACHE, 0o700),
    dir(STATE, 0o755),
    dir("/var/lib/fprint", 0o700),
    Mount {
        target: "/var/lib/bluetooth",
        mode: 0o700,
        group: None,
        placeholders: &["mesh"],
        children: &[],
    },
    dir("/var/lib/boltd", 0o700),
    Mount {
        target: "/var/cache/cups",
        mode: 0o770,
        group: Some(c"lp"),
        placeholders: &["rss"],
        children: &[("rss", 0o775)],
    },
    Mount {
        target: "/var/spool/cups",
        mode: 0o710,
        group: Some(c"lp"),
        placeholders: &["tmp"],
        children: &[("tmp", 0o1770)],
    },
    dir("/var/lib/NetworkManager", 0o700),
    dir("/etc/NetworkManager/system-connections", 0o700),
];

const DIAGNOSTICS: &[Mount] = &[
    dir("/var/log/journal", 0o755),
    dir("/var/lib/systemd/coredump", 0o755),
    dir(REPORTS, 0o700),
];

fn systemd() -> bool {
    Path::new("/run/systemd/system").is_dir()
}

pub(super) fn attach_storage() -> Result<()> {
    let diagnostics = if systemd() { DIAGNOSTICS } else { &[] };
    attach_all(PRIVATE.iter().chain(diagnostics))
}

pub(super) fn activate() -> Result<()> {
    if systemd() {
        let mut units = vec![
            "NetworkManager.service",
            "trustd-diagnostics.service",
            "systemd-journal-flush.service",
            "crashd.socket",
        ];
        for optional in ["bluetooth.service", "cups.socket"] {
            if Path::new("/usr/lib/systemd/system").join(optional).exists() {
                units.push(optional);
            }
        }
        Tool::new("systemctl")
            .args(["--no-block", "start"])
            .args(units)
            .status()?;
    }
    if Path::new(STATE).join("packages").try_exists()? {
        Tool::new("systemctl")
            .args(["start", "luft-system-packages-unlock.service"])
            .status()?;
    }
    Ok(())
}
