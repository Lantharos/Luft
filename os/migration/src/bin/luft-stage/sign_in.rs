use std::fs::{self, File};
use std::io::Write;
use std::os::fd::AsFd;
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use anyhow::{Context, Result, ensure};
use luft_meet::handoff::Role;
use luft_sign_in_wire::{self as wire, Preparation, Secret};

use super::{nightly, stage};

const ROOT: &str = "/sysroot";

struct Drive {
    system: PathBuf,
    efi: PathBuf,
}

fn output(command: &mut Command) -> Result<String> {
    let result = command.output()?;
    ensure!(result.status.success(), "Cannot inspect system storage");
    Ok(String::from_utf8(result.stdout)?.trim().to_owned())
}

fn drive() -> Result<Option<Drive>> {
    let volume = output(Command::new("/usr/bin/findmnt").args([
        "-nro",
        "FSTYPE,FSROOT,SOURCE",
        "--mountpoint",
        ROOT,
    ]))?;
    let Some(source) = volume.strip_prefix("btrfs / ") else {
        return Ok(None);
    };
    let devices = output(Command::new("/usr/bin/lsblk").args(["-snro", "TYPE,KNAME", source]))?;
    let mut rows = devices.lines();
    if !rows.next().is_some_and(|line| line.starts_with("crypt ")) {
        return Ok(None);
    }
    let partition = rows
        .next()
        .and_then(|line| line.strip_prefix("part "))
        .context("Missing system partition")?;
    let system = Path::new("/dev").join(partition);
    let disk = rows
        .next()
        .and_then(|line| line.strip_prefix("disk "))
        .context("Missing physical disk")?;
    ensure!(rows.next().is_none(), "Expected one physical partition");
    let entries = output(
        Command::new("/usr/bin/lsblk")
            .args(["-nrpo", "NAME,PARTTYPE"])
            .arg(Path::new("/dev").join(disk)),
    )?;
    let mut candidates = entries.lines().filter_map(|row| {
        let (path, guid) = row.split_once(' ')?;
        (guid == Role::Start.partition_type()).then(|| PathBuf::from(path))
    });
    let efi = candidates.next().context("Missing EFI partition")?;
    ensure!(candidates.next().is_none(), "Multiple EFI partitions");
    Ok(Some(Drive { system, efi }))
}

pub(super) fn gate() -> Result<()> {
    if Path::new(ROOT).join("luft-accounts").try_exists()?
        || !Path::new(ROOT).join("state/os/default/var/home").is_dir()
    {
        return Ok(());
    }
    if drive()?.is_none() {
        return Ok(());
    }
    fs::DirBuilder::new()
        .mode(0o700)
        .recursive(true)
        .create(wire::GATE)?;
    if Path::new("/sys/fs/selinux/enforce").exists() {
        ensure!(
            Command::new("/usr/bin/restorecon")
                .args(["-F", wire::GATE])
                .status()?
                .success(),
            "Cannot label migration directory"
        );
    }
    ensure!(
        Command::new("/usr/bin/systemctl")
            .args(["start", "luft-migration.socket"])
            .status()?
            .success()
            && Path::new(wire::MIGRATION).try_exists()?,
        "Cannot enable migration"
    );
    Ok(())
}

fn invoke(command: &mut Command, key: &[u8]) -> Result<bool> {
    let mut child = command
        .stdout(Stdio::null())
        .stdin(Stdio::piped())
        .spawn()?;
    let sent = child.stdin.take().unwrap().write_all(key);
    let status = child.wait()?;
    sent?;
    Ok(status.success())
}

pub(super) fn serve() -> Result<()> {
    let mut socket = UnixStream::from(std::io::stdin().as_fd().try_clone_to_owned()?);
    let key: Secret = wire::read(&mut socket)?;
    let result = prepare(key).unwrap_or_else(|error| {
        eprintln!("Cannot prepare storage: {error:#}");
        Preparation::Failed
    });
    wire::write(&mut socket, &result)?;
    Ok(())
}

fn clear_partial_staging(mount: &Path) -> Result<()> {
    for name in ["public.img", "startup.img"] {
        let path = mount.join(name);
        if path.symlink_metadata().is_ok() {
            fs::remove_file(path)?;
        }
    }
    let network = mount.join("state/os/default/etc/NetworkManager");
    if network.symlink_metadata().is_ok() {
        fs::remove_dir_all(network)?;
    }
    for entry in fs::read_dir(mount)? {
        let entry = entry?;
        let name = entry.file_name();
        let bytes = name.as_encoded_bytes();
        if bytes.starts_with(b".luft-stage-") || bytes.starts_with(b".staging.") {
            let _ = fs::remove_dir_all(entry.path());
        }
    }
    Ok(())
}

fn clear_efi_request_if_unstarted(efi: &Path) -> Result<bool> {
    let dir = tempfile::tempdir_in("/run")?;
    let mounted = Command::new("/usr/bin/mount")
        .args(["-t", "vfat", "-o", "nosuid,noexec,nodev,umask=0077"])
        .arg(efi)
        .arg(dir.path())
        .status()?;
    ensure!(mounted.success(), "Cannot inspect EFI partition");
    let result = (|| -> Result<bool> {
        if dir.path().join("luft-relocation").try_exists()? {
            return Ok(true);
        }
        for name in ["luft-request", "luft-request.tmp"] {
            let path = dir.path().join(name);
            if path.try_exists()? {
                fs::remove_file(path)?;
            }
        }
        File::open(dir.path())?.sync_all()?;
        Ok(false)
    })();
    let unmounted = Command::new("/usr/bin/umount").arg(dir.path()).status()?;
    ensure!(unmounted.success(), "EFI is busy");
    result
}

fn prepare(key: Secret) -> Result<Preparation> {
    let gate = Path::new(wire::GATE);
    let lock = File::open(gate)?;
    lock.try_lock()?;
    ensure!(
        key.len() < 256 && !key.expose().contains(&b'\n'),
        "Invalid disk key"
    );
    if !luft_meet::resize::external_power()? {
        return Ok(Preparation::Power);
    }
    let drive = drive()?.context("Expected an encrypted installation")?;
    let uuid = output(
        Command::new("/usr/bin/cryptsetup")
            .arg("luksUUID")
            .arg(&drive.system),
    )?;
    let mut verify = Command::new("/usr/bin/trustctl");
    verify
        .args(["encryption", "verify-relocation"])
        .arg(&drive.system)
        .arg(uuid);
    if !invoke(&mut verify, key.expose())? {
        return Ok(Preparation::WrongKey);
    }
    let args = nightly::running()?;
    let staged = gate.join("staged");
    let image = args.mount.join("public.img");
    if staged.try_exists()? {
        let info = image.symlink_metadata()?;
        ensure!(
            info.is_file() && info.uid() == 0 && fs::read_to_string(&staged)? == args.digest,
            "Staged system changed"
        );
    } else {
        let digest = args.digest.clone();
        ensure!(
            fs::metadata("/proc/self/ns/mnt")?.ino() != fs::metadata("/proc/1/ns/mnt")?.ino(),
            "Staging requires a private mount namespace"
        );
        ensure!(
            Command::new("/usr/bin/mount")
                .args(["-o", "remount,bind,rw", ROOT])
                .status()?
                .success(),
            "Cannot prepare the system in the staging mount namespace"
        );
        if !clear_efi_request_if_unstarted(&drive.efi)? {
            clear_partial_staging(&args.mount)?;
        }
        stage(args)?;
        fs::write(staged, digest)?;
    }
    let mut authorize = Command::new("/usr/libexec/luft-migration");
    authorize
        .arg("--boot")
        .arg(drive.efi)
        .arg("authorize")
        .arg(drive.system)
        .arg(image);
    ensure!(
        invoke(&mut authorize, key.expose())?,
        "Cannot queue the upgrade"
    );
    Ok(Preparation::Ready)
}
