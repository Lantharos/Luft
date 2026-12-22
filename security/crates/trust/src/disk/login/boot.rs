use std::ffi::CString;
use std::fs;
use std::path::Path;

use anyhow::{Context, Result, ensure};
use rustix::mount::{MountFlags, UnmountFlags, mount, mount_bind, unmount};

use super::{STATE_TYPE, adjacent, private_dir};
use crate::disk::unlock::{account, luks};
use crate::system::host::blocks;

const ROOT: &str = "/sysroot/sysroot";
const IMAGE: &str = "/run/luft-image";
const CONFIGURATION: &[&str] = &[
    "NetworkManager",
    "anacrontab",
    "authselect",
    "bashrc",
    "binfmt.d",
    "containers",
    "cron.d",
    "cron.daily",
    "cron.hourly",
    "cron.monthly",
    "cron.weekly",
    "crontab",
    "crypto-policies",
    "crypttab",
    "dbus-1",
    "environment",
    "environment.d",
    "fonts",
    "fprintd.conf",
    "fstab",
    "greetd",
    "init.d",
    "ld.so.cache",
    "ld.so.conf",
    "ld.so.conf.d",
    "login.defs",
    "modprobe.d",
    "modules-load.d",
    "p11-kit",
    "pam.d",
    "pam_pkcs11",
    "pkcs11",
    "pki/rpm-gpg",
    "pki/tls",
    "polkit-1",
    "profile",
    "profile.d",
    "rc.d",
    "security",
    "selinux",
    "shells",
    "ssh/sshd_config",
    "ssh/sshd_config.d",
    "sudoers",
    "sudoers.d",
    "sysctl.d",
    "systemd",
    "sysusers.d",
    "tmpfiles.d",
    "udev",
    "xdg",
];

fn split() -> Result<bool> {
    let Some(root) = blocks::mount_at(ROOT) else {
        return Ok(false);
    };
    ensure!(
        !Path::new(ROOT).join("luft-importing").try_exists()?,
        "Finish importing all homes before starting Luft"
    );
    let marker = Path::new(ROOT).join("luft-accounts");
    match marker.symlink_metadata() {
        Ok(_) => {
            private_dir(&marker)?;
            adjacent(&root.source)?;
            return Ok(true);
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => (),
        Err(error) => return Err(error.into()),
    }
    if let Some(part_name) = blocks::kernel_name(&root.source)
        && let Some(disk) = blocks::disk_of(&part_name)
    {
        for part in blocks::partitions_of(&disk) {
            if part == part_name {
                continue;
            }
            ensure!(
                blocks::partition_type(&part).as_deref() != Some(STATE_TYPE)
                    && !luks::read(&blocks::device(&part), None, 0)?
                        .is_some_and(|header| header.has(account::TOKEN)),
                "Missing account storage marker"
            );
        }
    }
    Ok(false)
}

fn absent(path: &Path) -> Result<()> {
    match path.symlink_metadata() {
        Ok(_) => anyhow::bail!("Unexpected startup file {}", path.display()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

fn configuration() -> Result<()> {
    let image = Path::new(IMAGE).join("etc");
    let system = Path::new("/sysroot/etc");
    ensure!(
        system.canonicalize()? == system && image.is_dir(),
        "Missing system configuration"
    );
    for name in CONFIGURATION {
        let source = image.join(name);
        let target = system.join(name);
        if !source.try_exists()? {
            absent(&target)?;
            continue;
        }
        ensure!(
            source.canonicalize()? == source && target.canonicalize()? == target,
            "Unexpected /etc/{name} link"
        );
        mount_bind(&source, &target).with_context(|| format!("Could not protect /etc/{name}"))?;
    }
    absent(&system.join("ld.so.preload"))?;
    ensure!(
        fs::read_link(system.join("nsswitch.conf"))? == fs::read_link(image.join("nsswitch.conf"))?,
        "Unexpected name service configuration"
    );
    Ok(())
}

fn volatile(name: &str, flags: MountFlags, options: &str) -> Result<()> {
    let mut target = Path::new("/sysroot/var").to_owned();
    ensure!(target.canonicalize()? == target, "Unexpected /var link");
    for directory in name.split('/') {
        target.push(directory);
        if !target.try_exists()? {
            fs::create_dir(&target)?;
        }
        ensure!(
            target.symlink_metadata()?.is_dir(),
            "Unexpected /var/{name} link"
        );
    }
    let data = CString::new(options)?;
    mount("tmpfs", &target, "tmpfs", flags, data.as_c_str())
        .with_context(|| format!("Could not mount volatile /var/{name}"))?;
    Ok(())
}

pub fn protect() -> Result<()> {
    if !split()? {
        return Ok(());
    }
    let root = blocks::mount_at("/sysroot").context("Missing bootc deployment")?;
    ensure!(
        root.source.to_string_lossy().starts_with("composefs:")
            && fs::read_to_string("/proc/cmdline")?
                .split_whitespace()
                .any(|arg| arg.starts_with("composefs.digest=")),
        "Account storage requires a sealed deployment"
    );
    fs::create_dir_all(IMAGE)?;
    mount_bind("/sysroot", IMAGE).context("Could not bind system image")?;
    let protected = configuration();
    unmount(IMAGE, UnmountFlags::empty()).context("Could not release system image bind")?;
    protected?;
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
    volatile(
        "usrlocal",
        MountFlags::RDONLY | MountFlags::NOSUID | MountFlags::NODEV | MountFlags::NOEXEC,
        "mode=0755,size=4k",
    )?;
    fs::create_dir_all("/run/systemd/coredump.conf.d")?;
    fs::write(
        "/run/systemd/coredump.conf.d/90-luft.conf",
        "[Coredump]\nStorage=none\nProcessSizeMax=0\n",
    )?;
    fs::create_dir_all("/run/systemd/sleep.conf.d")?;
    fs::write(
        "/run/systemd/sleep.conf.d/90-luft.conf",
        "[Sleep]\nAllowHibernation=no\nAllowHybridSleep=no\nAllowSuspendThenHibernate=no\n",
    )?;
    Ok(())
}
