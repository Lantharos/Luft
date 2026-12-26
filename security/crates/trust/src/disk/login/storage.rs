use std::ffi::CStr;
use std::fs::{self, DirBuilder, Metadata, Permissions};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, PermissionsExt, chown};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::fs::{AtFlags, CWD, StatxAttributes, StatxFlags, statx};
use rustix::mount::{UnmountFlags, mount_bind, unmount};

use super::partition::installed;
use crate::disk::home;
use crate::drives;
use crate::system::host::blocks;
use crate::system::host::command::Tool;
use crate::system::host::mounts::allow_set_user_id;

const STATE: &str = "/var/lib/luft/system-packages";
const CACHE: &str = "/var/cache/luft/system-packages";

const REPORTS: &str = "/var/lib/crashd";
const JOURNAL: &str = "/var/log/journal";
const TEMPORARY: &str = "/var/tmp";
const SWAP: &str = "/var/swap";
const EXTENSIONS: [&str; 2] = ["/var/lib/extensions", "/var/lib/luft/dev-layer"];
/// Where what was written before storage opened is taken over.
const CARRIED: [&str; 2] = ["/var/lib/flatpak", "/var/roothome"];
const LOCAL_PROGRAMS: &str = "/var/usrlocal";
/// What administrators keep outside homes. Nothing in here from before storage opened is taken over.
pub(super) const LOCAL: [&str; 3] = [LOCAL_PROGRAMS, "/var/srv", "/var/lib/containers"];
const SERVICE_TEMPORARY: &str = "systemd-private-";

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
    let collector = spec.target == REPORTS && info.mode() & 0o077 == 0;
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

pub(super) fn source(target: &str) -> PathBuf {
    Path::new(home::STATE)
        .join("state/os/default")
        .join(&target[1..])
}

fn same(a: &Metadata, b: &Metadata) -> bool {
    a.dev() == b.dev() && a.ino() == b.ino()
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
    ensure!(
        same(&source(target).metadata()?, &fs::symlink_metadata(target)?),
        "Unexpected mount at {target}"
    );
    Ok(true)
}

pub(crate) fn stored(target: &str) -> bool {
    !installed() || blocks::mount_at(target).is_some()
}

pub(crate) fn host_secret() -> Option<PathBuf> {
    installed().then(|| source("/var/lib/systemd/credential.secret"))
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

pub(super) fn unbind(target: &str) -> Result<()> {
    unmount(target, UnmountFlags::empty()).with_context(|| format!("Could not unmount {target}"))
}

pub(super) fn relabel(paths: &[PathBuf]) -> Result<()> {
    if !paths.is_empty() && Path::new("/sys/fs/selinux/enforce").exists() {
        Tool::new("restorecon").arg("-F").args(paths).status()?;
    }
    Ok(())
}

fn temporary(path: &Path) -> Result<()> {
    DirBuilder::new().mode(0o700).recursive(true).create(path)?;
    fs::set_permissions(path, Permissions::from_mode(0o1777))?;
    Ok(())
}

fn attach_temporary() -> Result<()> {
    let backing = source(TEMPORARY);
    temporary(&backing)?;
    if same(&backing.metadata()?, &fs::symlink_metadata(TEMPORARY)?) {
        return Ok(());
    }
    let mut services = Vec::new();
    for entry in fs::read_dir(TEMPORARY)? {
        let name = entry?.file_name();
        if name
            .to_str()
            .is_some_and(|name| name.starts_with(SERVICE_TEMPORARY))
        {
            services.push(name);
        }
    }
    mount_bind(&backing, TEMPORARY)?;
    relabel(&[PathBuf::from(TEMPORARY)])?;
    for name in services {
        temporary(&Path::new(TEMPORARY).join(name).join("tmp"))?;
    }
    Ok(())
}

fn attach_folder(target: &str) -> Result<()> {
    let backing = source(target);
    fs::create_dir_all(&backing)?;
    let shown = fs::symlink_metadata(target)?;
    if same(&backing.metadata()?, &shown) {
        return Ok(());
    }
    fs::set_permissions(&backing, shown.permissions())?;
    if CARRIED.contains(&target) {
        Tool::new("cp")
            .args(["--archive", "--update=none", "--no-target-directory"])
            .args([Path::new(target), backing.as_path()])
            .status()?;
    }
    mount_bind(&backing, target)?;
    relabel(&[PathBuf::from(target)])
}

fn attach_local(target: &str) -> Result<()> {
    let backing = source(target);
    for folder in [&backing, Path::new(target)] {
        if !folder.try_exists()? {
            fs::create_dir_all(folder)?;
            fs::set_permissions(folder, Permissions::from_mode(0o755))?;
        }
    }
    if same(&backing.metadata()?, &fs::symlink_metadata(target)?) {
        return Ok(());
    }
    mount_bind(&backing, target)?;
    relabel(&[PathBuf::from(target)])?;
    if target == LOCAL_PROGRAMS {
        allow_set_user_id(Path::new(target), true)?;
        Tool::new("systemd-tmpfiles")
            .args(["--create", "--prefix", target])
            .status()?;
    }
    Ok(())
}

fn attach_all(private: &[Mount], optional: &[Mount]) -> Result<()> {
    let mut mounted = Vec::new();
    let mut labels = Vec::new();
    let result = private
        .iter()
        .try_for_each(|spec| attach(spec, &mut mounted, &mut labels))
        .and_then(|()| {
            for spec in optional {
                if let Err(error) = attach(spec, &mut mounted, &mut labels) {
                    eprintln!("Could not keep {} encrypted: {error:#}", spec.target);
                }
            }
            relabel(&labels)
        });
    if result.is_err() {
        for target in mounted.into_iter().rev() {
            unbind(target)?;
        }
    }
    result
}

pub(super) fn check_fingerprints() -> Result<()> {
    ensure!(attached("/var/lib/fprint")?, "Missing private fingerprints");
    Ok(())
}

pub(super) fn attach_fingerprints() -> Result<()> {
    attach_all(&[dir("/var/lib/fprint", 0o700)], &[])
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

const OPTIONAL: &[Mount] = &[
    dir(SWAP, 0o700),
    dir(drives::FOLDER, 0o700),
    dir(JOURNAL, 0o755),
    dir("/var/lib/systemd/coredump", 0o755),
    dir(REPORTS, 0o700),
];

pub(super) fn settings() -> impl Iterator<Item = &'static str> {
    PRIVATE
        .iter()
        .map(|spec| spec.target)
        .filter(|target| target.starts_with("/etc/"))
}

/// What a computer without an owner keeps in memory: everything its owner's encrypted storage will
/// hold, which has to be empty on the drive until then.
pub(in crate::disk) fn in_memory() -> impl Iterator<Item = (&'static str, String)> {
    PRIVATE
        .iter()
        .chain(OPTIONAL)
        .filter(|spec| ![SWAP, JOURNAL].contains(&spec.target))
        .map(|spec| {
            let group = spec.group.map_or("root".into(), CStr::to_string_lossy);
            let line = |path: &str, mode: u32| format!("d {path} {mode:04o} root {group} -\n");
            let children = spec
                .children
                .iter()
                .map(|(child, mode)| line(&format!("{}/{child}", spec.target), *mode));
            let rules = std::iter::once(line(spec.target, spec.mode))
                .chain(children)
                .collect();
            (spec.target, rules)
        })
}

fn systemd() -> bool {
    Path::new("/run/systemd/system").is_dir()
}

pub(super) fn attach_storage() -> Result<()> {
    let optional = if systemd() { OPTIONAL } else { &[] };
    attach_all(PRIVATE, optional)?;
    if !systemd() {
        return Ok(());
    }
    if let Err(error) = attach_temporary() {
        eprintln!("Temporary files stay in memory: {error:#}");
    }
    for target in EXTENSIONS.into_iter().chain(CARRIED) {
        if let Err(error) = attach_folder(target) {
            eprintln!("Leaving out what storage keeps for {target}: {error:#}");
        }
    }
    for target in LOCAL {
        if let Err(error) = attach_local(target) {
            eprintln!("Leaving out what storage keeps for {target}: {error:#}");
        }
    }
    Ok(())
}

fn start(arguments: &[&str]) {
    if let Err(error) = Tool::new("systemctl").arg("start").args(arguments).status() {
        eprintln!("Something didn't start after sign-in: {error:#}");
    }
}

pub(super) fn activate() {
    if systemd() {
        start(&["--no-block", "trustd-storage.target"]);
        start(&["luft-system-packages-unlock.service"]);
    }
}
