use std::ffi::CString;
use std::fs;
use std::os::unix::fs::{MetadataExt, PermissionsExt, symlink};
use std::path::Path;

use anyhow::{Context, Result, ensure};
use rustix::fs::CWD;
use rustix::mount::{
    MountFlags, MountPropagationFlags, MoveMountFlags, OpenTreeFlags, UnmountFlags, mount,
    mount_bind, mount_change, mount_remount, move_mount, open_tree, unmount,
};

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
    "credstore",
    "credstore.encrypted",
    "cron.d",
    "cron.daily",
    "cron.hourly",
    "cron.monthly",
    "cron.weekly",
    "crontab",
    "crypto-policies",
    "crypttab",
    "dbus-1",
    "egl",
    "environment",
    "environment.d",
    "fonts",
    "fprintd.conf",
    "glvnd",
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
    "reader.conf.d",
    "request-key.conf",
    "request-key.d",
    "security",
    "selinux",
    "shells",
    "ssh/sshd_config",
    "ssh/sshd_config.d",
    "sudo.conf",
    "sudoers",
    "sudoers.d",
    "sysconfig",
    "sysctl.conf",
    "sysctl.d",
    "systemd",
    "sysusers.d",
    "tmpfiles.d",
    "udev",
    "userdb",
    "vulkan",
    "wireplumber",
    "xdg",
];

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

fn validate_fstab(path: &Path) -> Result<()> {
    if !path.try_exists()? {
        return Ok(());
    }
    ensure!(
        path.symlink_metadata()?.is_file() && path.canonicalize()? == path,
        "Unexpected /etc/fstab link"
    );
    for line in fs::read_to_string(path)?.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let fields: Vec<_> = trimmed.split_whitespace().collect();
        ensure!(fields.len() >= 4, "Invalid /etc/fstab entry");
        let mountpoint = fields[1];
        let fstype = fields[2];
        let options = fields[3];
        let allowed_root = ["/mnt/", "/media/", "/run/media/"]
            .iter()
            .any(|prefix| mountpoint.starts_with(prefix) && mountpoint.len() > prefix.len());
        let normal_only = Path::new(mountpoint).components().all(|c| {
            matches!(
                c,
                std::path::Component::RootDir | std::path::Component::Normal(_)
            )
        });
        ensure!(
            allowed_root && normal_only,
            "Unsafe /etc/fstab mountpoint {mountpoint}"
        );
        ensure!(
            !matches!(
                fstype,
                "overlay" | "none" | "bind" | "proc" | "sysfs" | "devtmpfs" | "tmpfs"
            ),
            "Unsafe /etc/fstab filesystem {fstype}"
        );
        for option in options.split(',') {
            ensure!(
                !matches!(option, "bind" | "rbind" | "move" | "remount")
                    && !option.starts_with("x-initrd.")
                    && !option.starts_with("lowerdir=")
                    && !option.starts_with("upperdir=")
                    && !option.starts_with("workdir="),
                "Unsafe /etc/fstab option {option}"
            );
        }
    }
    Ok(())
}

fn protect_tls(source: &Path, target: &Path) -> Result<()> {
    let certs = target.join("certs");
    let info = certs.symlink_metadata()?;
    ensure!(
        info.is_dir() && info.uid() == 0 && info.mode() & 0o022 == 0,
        "Unsafe certificate directory"
    );
    let index = open_tree(
        CWD,
        &certs,
        OpenTreeFlags::OPEN_TREE_CLONE | OpenTreeFlags::OPEN_TREE_CLOEXEC,
    )?;
    mount_bind(source, target)?;
    mount_change(target, MountPropagationFlags::PRIVATE)?;
    move_mount(
        index,
        "",
        CWD,
        &certs,
        MoveMountFlags::MOVE_MOUNT_F_EMPTY_PATH,
    )?;
    Ok(())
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
        if *name == "pki/tls" {
            protect_tls(&source, &target).context("Could not protect TLS configuration")?;
        } else {
            mount_bind(&source, &target)
                .with_context(|| format!("Could not protect /etc/{name}"))?;
        }
    }
    validate_fstab(&system.join("fstab"))?;
    absent(&system.join("ld.so.preload"))?;
    ensure!(
        fs::read_link(system.join("nsswitch.conf"))? == fs::read_link(image.join("nsswitch.conf"))?,
        "Unexpected name service configuration"
    );
    Ok(())
}

fn volatile(name: &str, flags: MountFlags, options: &str) -> Result<std::path::PathBuf> {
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
    Ok(target)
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
