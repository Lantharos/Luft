use std::fs;
use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{MARKER, ROOT_TYPE, check_type, device, home, layout, startup};
use crate::disk::layout::parts::btrfs;
use crate::disk::unlock::{account, keys, luks};
use crate::system::host::{blocks, command::Tool};
use crate::system::secrets::secret::Secret;

fn verify_source(header: &luks::Header) -> Result<()> {
    let recovery = header.slots_of(luks::RECOVERY);
    let rotating = header.reencrypting == Some(luks::Direction::NewKey);
    ensure!(
        header
            .tokens
            .iter()
            .all(|(_, token)| matches!(token.kind.as_str(), luks::TPM2 | luks::RECOVERY))
            && (recovery.len() == 1 || (rotating && recovery.len() == 2))
            && header.passphrase_slots().len() <= 1,
        "Unexpected startup credentials ({} recovery slots, {} unassigned)",
        recovery.len(),
        header.passphrase_slots().len()
    );
    Ok(())
}

fn power() -> Result<()> {
    for supply in fs::read_dir("/sys/class/power_supply")? {
        let path = supply?.path();
        if fs::read_to_string(path.join("type"))?.trim() != "Battery"
            || fs::read_to_string(path.join("scope")).is_ok_and(|scope| scope.trim() == "Device")
            || fs::read_to_string(path.join("present")).is_ok_and(|value| value.trim() == "0")
        {
            continue;
        }
        let status = fs::read_to_string(path.join("status"))?;
        ensure!(
            matches!(status.trim(), "Charging" | "Full" | "Not charging"),
            "Connect the computer to power before moving storage"
        );
    }
    Ok(())
}

fn member() -> Result<btrfs::Member> {
    let mut devices = btrfs::members_at(home::STATE)?;
    ensure!(devices.len() == 1, "Expected one file system device");
    let member = devices.remove(0);
    ensure!(
        fs::canonicalize(&member.path)? == fs::canonicalize("/dev/mapper/luft-machine")?,
        "Unexpected file system device"
    );
    Ok(member)
}

pub fn prepare(partition: &Path, uuid: &str, space_mib: u64, recovery: &Secret) -> Result<()> {
    ensure!(
        crate::disk::in_initrd()? && !Path::new(MARKER).try_exists()?,
        "Only available during offline conversion"
    );
    let _lock = layout::claim()?;
    check_type(partition, ROOT_TYPE)?;
    let source = blocks::kernel_name(partition).context("Missing system partition")?;
    ensure!(
        blocks::holders(&source).is_empty(),
        "System partition in use"
    );
    let header = startup::metadata(partition)?;
    ensure!(
        header.uuid == uuid
            && header.reencrypting.is_none()
            && (header.has(luks::TPM2) || !header.passphrase_slots().is_empty()),
        "Unexpected system volume"
    );
    verify_source(&header)?;
    let space = space_mib
        .checked_mul(1 << 20)
        .context("Invalid partition size")?;
    ensure!(space >= 8 << 20, "Partition too small");
    power()?;
    let key = keys::recovery_key(recovery)?;
    home::with_recovery(partition, &key, || {
        let mount = blocks::mount_at(home::STATE).context("Missing system mount")?;
        ensure!(
            mount.subvolume == "/" && mount.fstype == "btrfs",
            "Expected the system file system"
        );
        let mapped = blocks::kernel_name(&mount.source).context("Missing system mapping")?;
        let size = blocks::size_bytes(&mapped)
            .checked_sub(space)
            .context("Insufficient space")?;
        let current = member()?;
        if current.size <= size {
            return Ok(());
        }
        let stats = rustix::fs::statvfs(home::STATE)?;
        ensure!(
            stats.f_frsize * stats.f_bavail > current.size - size,
            "Free more space before migration"
        );
        btrfs::resize_at(home::STATE, current.devid, Some(size))?;
        ensure!(
            member()?.size <= size,
            "File system still spans the relocation area"
        );
        Ok(())
    })
}

pub fn rotate(uuid: &str, resume: bool, typed: &Secret) -> Result<()> {
    ensure!(
        crate::disk::in_initrd()? && !Path::new(MARKER).try_exists()?,
        "Only available during offline conversion"
    );
    let _lock = layout::claim()?;
    let device = device()?;
    let name = blocks::kernel_name(&device).context("Missing machine partition")?;
    ensure!(
        blocks::holders(&name).is_empty(),
        "Machine partition in use"
    );
    let header = startup::metadata(&device)?;
    ensure!(header.uuid == uuid, "Different machine partition");
    verify_source(&header)?;
    let key = keys::recovery_key(typed)?;
    let mut command =
        Tool::new("cryptsetup").args(["reencrypt", "--batch-mode", "--key-file", "-"]);
    if !resume {
        let slot = account::verify_recovery(&device, &key)?;
        ensure!(
            header.has(luks::TPM2) || !header.passphrase_slots().is_empty(),
            "No startup credentials to retire"
        );
        command
            .args([
                "--init-only",
                "--resilience",
                "journal",
                "--pbkdf",
                "argon2id",
                "--key-slot",
            ])
            .arg(slot.to_string())
            .args(luks::CIPHER)
            .arg(&device)
            .input(&key)
            .unhurried()
            .status()?;
        ensure!(
            startup::metadata(&device)?.reencrypting == Some(luks::Direction::NewKey),
            "Machine key change did not start"
        );
        return Ok(());
    }
    if let Some(direction) = header.reencrypting {
        ensure!(
            direction == luks::Direction::NewKey,
            "Unexpected encryption operation"
        );
        command = command.arg("--resume-only");
        command.arg(&device).input(&key).unhurried().status()?;
    }
    let finished = startup::metadata(&device)?;
    let slot = account::verify_recovery(&device, &key)?;
    ensure!(
        finished.uuid == uuid && finished.keyslots == [slot],
        "Unexpected machine keyslots"
    );
    if finished.has(luks::TPM2) {
        ensure!(
            finished.slots_of(luks::TPM2).is_empty(),
            "Unexpected TPM slot"
        );
        keys::remove_tokens(&device, &finished, luks::TPM2)?;
    }
    Ok(())
}
