use std::fs;
use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{STATE_TYPE, adjacent, private_dir};
use crate::system::host::{blocks, command::Tool};

const ROOT: &str = "/sysroot/sysroot";
const IMAGE: &str = "/run/luft-image";
const CONFIGURATION: &[&str] = &[
    "NetworkManager",
    "authselect",
    "bashrc",
    "binfmt.d",
    "dbus-1",
    "greetd",
    "ld.so.cache",
    "ld.so.conf",
    "ld.so.conf.d",
    "login.defs",
    "modprobe.d",
    "modules-load.d",
    "pam.d",
    "polkit-1",
    "profile",
    "profile.d",
    "security",
    "selinux",
    "shells",
    "sudoers",
    "sudoers.d",
    "sysctl.d",
    "systemd",
    "sysusers.d",
    "tmpfiles.d",
    "udev",
    "environment",
    "environment.d",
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
    if let Some(disk) = blocks::kernel_name(&root.source).and_then(|part| blocks::disk_of(&part)) {
        ensure!(
            !blocks::partitions_of(&disk)
                .iter()
                .any(|part| blocks::partition_type(part).as_deref() == Some(STATE_TYPE)),
            "Missing account storage marker"
        );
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
        Tool::new("mount")
            .arg("--bind")
            .arg(&source)
            .arg(&target)
            .status()?;
    }
    absent(&system.join("ld.so.preload"))?;
    ensure!(
        fs::read_link(system.join("nsswitch.conf"))? == fs::read_link(image.join("nsswitch.conf"))?,
        "Unexpected name service configuration"
    );
    Ok(())
}

fn volatile(name: &str, options: &str) -> Result<()> {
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
    Tool::new("mount")
        .args(["-t", "tmpfs", "-o", options, "tmpfs"])
        .arg(target)
        .status()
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
    Tool::new("mount")
        .args(["--bind", "/sysroot", IMAGE])
        .status()?;
    let protected = configuration();
    Tool::new("umount").arg(IMAGE).status()?;
    protected?;
    volatile("log", "nosuid,nodev,noexec,mode=0755,size=128M")?;
    volatile("cache/ldconfig", "nosuid,nodev,noexec,mode=0700,size=16M")?;
    volatile("tmp", "nosuid,nodev,mode=1777,size=25%")?;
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
