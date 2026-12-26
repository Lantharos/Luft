mod accounts;
mod configuration;
mod fstab;
pub(super) use configuration::set_aside;

use std::ffi::CString;
use std::fs;
use std::io::ErrorKind;
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::{Path, PathBuf};

use crate::disk::unlock::{account, luks};
use anyhow::{Context, Result, ensure};
use luft_meet::resize::STATE_TYPE;
use luft_storage::unclaimed::{Marker, WaitingFor};
use rustix::mount::{MountFlags, UnmountFlags, mount, mount_bind, mount_remount, unmount};

use super::account::private_dir;
use super::partition::{ACCOUNTS, adjacent};
use super::storage;
use crate::paths;
use crate::system::host::blocks;

pub(in crate::disk) const SYSTEM: &str = "/sysroot";
pub(in crate::disk) const ROOT: &str = "/sysroot/sysroot";
const IMAGE: &str = "/run/luft-image";

const USRLOCAL_SUBDIRS: &[&str] = &[
    "bin",
    "etc",
    "games",
    "include",
    "lib",
    "lib64",
    "libexec",
    "sbin",
    "share",
    "share/accountsservice",
    "share/accountsservice/interfaces",
    "share/polkit-1",
    "share/polkit-1/actions",
    "share/polkit-1/rules.d",
    "src",
];

const UNSIGNED: [&str; 4] = [
    "lib/extensions",
    "lib/extensions.mutable",
    "lib/confexts",
    "lib/luft/dev-layer",
];

const LINGERING: &str = "lib/systemd/linger";
const LOGIN_SCREEN: &str = "lib/greetd";
const ROOT_HOME: &str = "roothome";
const FLATPAKS: &str = "lib/flatpak";

fn holds_accounts(part: &str) -> bool {
    blocks::partition_type(part).as_deref() == Some(STATE_TYPE)
        || match luks::read(&blocks::device(part), None, 0) {
            Ok(header) => header.is_some_and(|header| header.has(account::TOKEN)),
            Err(error) => {
                eprintln!("Could not read the encryption of {part}: {error:#}");
                false
            }
        }
}

fn split() -> Result<bool> {
    let Some(root) = blocks::mount_at(ROOT) else {
        return Ok(false);
    };
    if Marker::at(Path::new(ROOT)).waiting_for()?.is_some() {
        ensure!(
            WaitingFor::running().is_some(),
            "Missing the settings an unclaimed computer starts with"
        );
        return Ok(false);
    }
    ensure!(
        !Path::new(ROOT).join("luft-importing").try_exists()?,
        "Finish importing all homes before starting Luft"
    );
    let marker = Path::new(ROOT).join(ACCOUNTS);
    match marker.symlink_metadata() {
        Ok(_) => {
            private_dir(&marker)?;
            adjacent(&root.source)?;
            return Ok(true);
        }
        Err(error) if error.kind() == ErrorKind::NotFound => (),
        Err(error) => return Err(error.into()),
    }
    if let Some(part_name) = blocks::kernel_name(&root.source)
        && let Some(disk) = blocks::disk_of(&part_name)
    {
        for part in blocks::partitions_of(&disk) {
            if part == part_name {
                continue;
            }
            ensure!(!holds_accounts(&part), "Missing account storage marker");
        }
    }
    Ok(false)
}

/// A real folder of the system that's about to start, made where it's missing.
pub(in crate::disk) fn folder(name: &Path) -> Result<PathBuf> {
    let mut target = PathBuf::from(SYSTEM);
    for directory in name {
        let parent = target.clone();
        target.push(directory);
        match target.symlink_metadata() {
            Ok(info) if info.is_dir() => continue,
            Ok(_) => configuration::set_aside(&target)?,
            Err(error) if error.kind() == ErrorKind::NotFound => (),
            Err(error) => return Err(error.into()),
        }
        fs::create_dir(&target)?;
        fs::set_permissions(&target, fs::Permissions::from_mode(0o755))?;
        paths::copy_label(&parent, &target)?;
    }
    Ok(target)
}

fn volatile(name: &str, flags: MountFlags, options: &str) -> Result<PathBuf> {
    let target = folder(&Path::new("var").join(name))?;
    let data = CString::new(options)?;
    mount("tmpfs", &target, "tmpfs", flags, data.as_c_str())
        .with_context(|| format!("Could not mount volatile /var/{name}"))?;
    Ok(target)
}

/// Works with the signed image's own files, below what's mounted over them.
pub(in crate::disk) fn with_image<T>(work: impl FnOnce(&Path) -> Result<T>) -> Result<T> {
    let root = blocks::mount_at("/sysroot").context("Missing bootc deployment")?;
    ensure!(
        root.source.to_string_lossy().starts_with("composefs:")
            && fs::read_to_string("/proc/cmdline")?
                .split_whitespace()
                .any(|arg| arg.starts_with("composefs.digest=")),
        "Account storage requires a sealed deployment"
    );
    fs::create_dir_all(IMAGE)?;
    mount_bind(SYSTEM, IMAGE).context("Could not bind system image")?;
    let result = work(Path::new(IMAGE));
    unmount(IMAGE, UnmountFlags::empty()).context("Could not release system image bind")?;
    result
}

/// Keeps what programs have in memory off the drive while there's no encrypted storage for it.
pub(in crate::disk) fn keep_memory_off_the_drive() -> Result<()> {
    let private: String = storage::settings()
        .map(|folder| format!("TemporaryFileSystem={folder}:mode=0700\n"))
        .collect();
    for (folder, settings) in [
        (
            "coredump.conf.d",
            "[Coredump]\nStorage=none\nProcessSizeMax=0\n",
        ),
        (
            "sleep.conf.d",
            "[Sleep]\nAllowHibernation=no\nAllowHybridSleep=no\nAllowSuspendThenHibernate=no\n",
        ),
        (
            "system/bootc-finalize-staged.service.d",
            &format!("[Service]\n{private}"),
        ),
    ] {
        let folder = Path::new("/run/systemd").join(folder);
        fs::create_dir_all(&folder)?;
        fs::write(folder.join("90-luft.conf"), settings)?;
    }
    Ok(())
}

pub fn protect() -> Result<()> {
    if !split()? {
        return Ok(());
    }
    with_image(configuration::apply)?;
    volatile(
        "log",
        MountFlags::NOSUID | MountFlags::NODEV | MountFlags::NOEXEC,
        "mode=0755,size=128M",
    )?;
    volatile(
        "cache/ldconfig",
        MountFlags::NOSUID | MountFlags::NODEV | MountFlags::NOEXEC,
        "mode=0700,size=16M",
    )?;
    volatile(
        "tmp",
        MountFlags::NOSUID | MountFlags::NODEV,
        "mode=1777,size=25%",
    )?;
    for name in UNSIGNED {
        volatile(
            name,
            MountFlags::RDONLY | MountFlags::NOSUID | MountFlags::NODEV | MountFlags::NOEXEC,
            "mode=0755,size=4k",
        )?;
    }
    for (name, options) in [
        (LINGERING, "mode=0755,size=64k"),
        (LOGIN_SCREEN, "mode=0700,size=128M"),
        (ROOT_HOME, "mode=0700,size=16M"),
        (FLATPAKS, "mode=0755,size=1M"),
    ] {
        volatile(
            name,
            MountFlags::NOSUID | MountFlags::NODEV | MountFlags::NOEXEC,
            options,
        )?;
    }
    let usrlocal = volatile(
        "usrlocal",
        MountFlags::NOSUID | MountFlags::NODEV | MountFlags::NOEXEC,
        "mode=0755,size=64k",
    )?;
    for sub in USRLOCAL_SUBDIRS {
        let path = usrlocal.join(sub);
        fs::create_dir(&path)?;
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755))?;
    }
    mount_remount(
        &usrlocal,
        MountFlags::RDONLY | MountFlags::NOSUID | MountFlags::NODEV | MountFlags::NOEXEC,
        "",
    )
    .context("Could not lock /var/usrlocal read-only")?;
    fs::create_dir_all("/run/tmpfiles.d")?;
    symlink("/dev/null", "/run/tmpfiles.d/luft-usr-local.conf")?;
    fs::write(
        "/run/tmpfiles.d/luft-volatile.conf",
        [LINGERING, ROOT_HOME, FLATPAKS]
            .map(|name| format!("z /var/{name}\n"))
            .concat(),
    )?;
    keep_memory_off_the_drive()
}
