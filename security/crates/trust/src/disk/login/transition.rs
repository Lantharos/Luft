use std::fs;
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::Path;

use anyhow::{Context, Result, ensure};

use super::{MARKER, ROOT_TYPE, check_type, device, home, layout, startup};
use crate::disk::layout::parts::btrfs;
use crate::disk::moving::copy::transfer;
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

fn verify_deployment(expected: &str, size: u64) -> Result<()> {
    let mut file = fs::File::options()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(Path::new(home::STATE).join("public.img"))?;
    let info = file.metadata()?;
    ensure!(
        info.is_file()
            && info.len() == size
            && info.uid() == 0
            && info.nlink() == 1
            && info.mode() & 0o022 == 0,
        "Expected a root-owned deployment image matching the public partition size"
    );
    let hash = transfer::digest(&mut file)?;
    ensure!(
        luft_meet::resize::deployment_sha256(&hash) == expected,
        "Staged deployment digest differs"
    );
    Ok(())
}

fn check_source(partition: &Path, uuid: &str) -> Result<()> {
    let header = startup::metadata(partition)?;
    ensure!(
        header.uuid == uuid
            && header.reencrypting.is_none()
            && (header.has(luks::TPM2) || !header.passphrase_slots().is_empty()),
        "Unexpected system volume"
    );
    verify_source(&header)
}

pub fn verify(partition: &Path, uuid: &str, recovery: &Secret) -> Result<()> {
    check_source(partition, uuid)?;
    account::verify_recovery(partition, recovery)?;
    Ok(())
}

pub fn prepare(
    partition: &Path,
    uuid: &str,
    space_mib: u64,
    deployment: Option<&str>,
    recovery: &Secret,
) -> Result<()> {
    ensure!(
        crate::disk::in_initrd()? && !Path::new(MARKER).try_exists()?,
        "Only available during offline conversion"
    );
    ensure!(
        luft_meet::resize::external_power()?,
        "Connect the computer to power before converting storage"
    );
    let _lock = layout::claim()?;
    check_type(partition, ROOT_TYPE)?;
    let source = blocks::kernel_name(partition).context("Missing system partition")?;
    ensure!(
        blocks::holders(&source).is_empty(),
        "System partition in use"
    );
    check_source(partition, uuid)?;
    let space = space_mib
        .checked_mul(1 << 20)
        .context("Invalid partition size")?;
    ensure!(space >= 8 << 20, "Partition too small");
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
        if let Some(digest) = deployment {
            verify_deployment(digest, space)?;
        }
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

pub fn release(system: &Path, digest: &str, typed: &Secret) -> Result<()> {
    ensure!(
        crate::disk::in_initrd()? && !Path::new(MARKER).try_exists()?,
        "Only available during offline conversion"
    );
    ensure!(
        luft_meet::resize::external_power()?,
        "Connect the computer to power before converting storage"
    );
    let _lock = layout::claim()?;
    let name = blocks::kernel_name(system).context("Missing public partition")?;
    let partition = super::adjacent(system)?;
    let mut published = fs::File::options()
        .read(true)
        .custom_flags(libc::O_EXCL)
        .open(system)?;
    ensure!(
        luft_meet::resize::deployment_sha256(&transfer::digest(&mut published)?) == digest,
        "Public system verification failed"
    );
    let size = blocks::size_bytes(&name);
    let machine = blocks::kernel_name(&partition).context("Missing machine partition")?;
    ensure!(
        blocks::holders(&machine).is_empty(),
        "Machine partition in use"
    );
    verify_source(&startup::metadata(&partition)?)?;
    let key = keys::recovery_key(typed)?;
    home::with_recovery(&partition, &key, || {
        member()?;
        let image = Path::new(home::STATE).join("public.img");
        if image.try_exists()? {
            verify_deployment(digest, size)?;
            fs::remove_file(image)?;
            rustix::fs::syncfs(fs::File::open(home::STATE)?)?;
        }
        Ok(())
    })
}

pub fn rotate(uuid: &str, resume: bool, typed: &Secret) -> Result<()> {
    ensure!(
        crate::disk::in_initrd()? && !Path::new(MARKER).try_exists()?,
        "Only available during offline conversion"
    );
    ensure!(
        luft_meet::resize::external_power()?,
        "Connect the computer to power before converting storage"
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
    let command = || Tool::new("cryptsetup").args(["reencrypt", "--batch-mode", "--key-file", "-"]);
    if header.reencrypting.is_none()
        && (header.has(luks::TPM2) && !header.slots_of(luks::TPM2).is_empty()
            || !header.passphrase_slots().is_empty())
    {
        let slot = account::verify_recovery(&device, &key)?;
        command()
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
        if !resume {
            return Ok(());
        }
    }
    let header = startup::metadata(&device)?;
    ensure!(resume, "Use --resume to finish the machine key change");
    if let Some(direction) = header.reencrypting {
        ensure!(
            direction == luks::Direction::NewKey,
            "Unexpected encryption operation"
        );
        let command = command().arg("--resume-only");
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
