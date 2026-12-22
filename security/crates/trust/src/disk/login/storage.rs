use std::fs::{self, DirBuilder, Permissions};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, PermissionsExt};
use std::path::Path;

use anyhow::{Result, ensure};

use super::home;
use crate::system::host::{blocks, command::Tool};

const STATE: &str = "/var/lib/luft/system-packages";
const CACHE: &str = "/var/cache/luft/system-packages";

const REPORTS: &str = "/var/lib/crashd";

fn user_uid(name: &std::ffi::CStr) -> Option<u32> {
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

fn folder(path: &Path, mode: u32, target: &str) -> Result<()> {
    if !path.try_exists()? {
        DirBuilder::new().mode(mode).recursive(true).create(path)?;
        fs::set_permissions(path, Permissions::from_mode(mode))?;
    }
    let info = path.symlink_metadata()?;
    let collector =
        target == REPORTS && info.uid() != 0 && user_uid(c"luft-crash-reports") == Some(info.uid());
    ensure!(
        info.is_dir()
            && (info.uid() == 0 || collector)
            && info.mode() & 0o022 == 0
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
    if blocks::mount_at(target).is_none() {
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

fn attach(target: &str, mode: u32) -> Result<bool> {
    let path = Path::new(target);
    let source = source(target);
    folder(&source, mode, target)?;
    folder(path, mode, target)?;
    if attached(target)? {
        return Ok(false);
    }
    ensure!(
        fs::read_dir(path)?.next().is_none(),
        "Expected an empty mount point at {target}"
    );
    super::bind(&source, target)?;
    Ok(true)
}

pub(super) fn check_fingerprints() -> Result<()> {
    ensure!(attached("/var/lib/fprint")?, "Missing private fingerprints");
    Ok(())
}

pub(super) fn attach_fingerprints() -> Result<()> {
    attach("/var/lib/fprint", 0o700)?;
    Ok(())
}

const PRIVATE: &[(&str, u32)] = &[
    (CACHE, 0o700),
    (STATE, 0o755),
    ("/var/lib/fprint", 0o700),
    ("/var/lib/bluetooth", 0o700),
    ("/var/lib/bolt", 0o700),
    ("/var/lib/cups", 0o755),
    ("/var/spool/cups", 0o710),
    ("/var/lib/NetworkManager", 0o700),
    ("/etc/NetworkManager/system-connections", 0o700),
];

const DIAGNOSTICS: &[(&str, u32)] = &[
    ("/var/log/journal", 0o755),
    ("/var/lib/systemd/coredump", 0o755),
    (REPORTS, 0o700),
];

fn systemd() -> bool {
    Path::new("/run/systemd/system").is_dir()
}

pub(super) fn attach_storage() -> Result<()> {
    let mut mounted = Vec::new();
    let diagnostics = if systemd() { DIAGNOSTICS } else { &[] };
    for &(target, mode) in PRIVATE.iter().chain(diagnostics) {
        match attach(target, mode) {
            Ok(true) => mounted.push(target),
            Ok(false) => (),
            Err(error) => {
                for path in mounted.into_iter().rev() {
                    Tool::new("umount").arg(path).status()?;
                }
                return Err(error);
            }
        }
    }
    Ok(())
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
