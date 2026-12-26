use std::fs::{self, File};
use std::io::Read;
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::Path;

use anyhow::{Context, Result, ensure};
use sha2::{Digest, Sha256};

use crate::disk::layout::parts::btrfs;
use crate::disk::login::partition::{MARKER, adjacent, check_type, device};
use crate::disk::splash::Bar;
use crate::disk::unlock::{account, keys, luks, startup};
use crate::disk::{home, layout};
use crate::drives::reencrypt;
use crate::system::host::{blocks, command::Tool};
use crate::system::secrets::secret::Secret;
use luft_meet::resize::ROOT_TYPE;

fn sha256(file: &mut File, size: u64) -> Result<[u8; 32]> {
    let mut hash = Sha256::new();
    let mut buffer = vec![0; 1 << 20];
    let mut bar = Bar::new("Checking the new system");
    let mut done = 0;
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            return Ok(hash.finalize().into());
        }
        hash.update(&buffer[..read]);
        done += read as u64;
        bar.show(done * 100 / size);
    }
}

fn reencrypt(partition: &Path, key: &Secret) -> Result<()> {
    let mut bar = Bar::new("Encrypting");
    reencrypt::finish_offline(partition, key, &mut |progress| {
        bar.show((progress.done * 100.0) as u64);
    })
}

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

fn member(device: &Path) -> Result<btrfs::Member> {
    let mut devices = btrfs::members_at(home::STATE)?;
    ensure!(devices.len() == 1, "Expected one file system device");
    let member = devices.remove(0);
    ensure!(
        fs::canonicalize(&member.path)? == fs::canonicalize(device)?,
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
    let hash = sha256(&mut file, size)?;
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
    encrypt: bool,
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
    let space = space_mib
        .checked_mul(1 << 20)
        .context("Invalid partition size")?;
    ensure!(space >= 8 << 20, "Partition too small");
    let key = keys::recovery_key(recovery)?;
    if encrypt {
        return encrypt_source(
            partition,
            uuid,
            space,
            deployment.context("Missing staged deployment")?,
            &key,
        );
    }
    check_source(partition, uuid)?;
    home::with_recovery(partition, &key, || {
        shrink(Path::new("/dev/mapper/luft-machine"), space, 0, deployment)
    })
}

fn shrink(device: &Path, space: u64, header: u64, deployment: Option<&str>) -> Result<()> {
    let mount = blocks::mount_at(home::STATE).context("Missing system mount")?;
    ensure!(
        mount.subvolume == "/" && mount.fstype == "btrfs",
        "Expected the system file system"
    );
    let mapped = blocks::kernel_name(&mount.source).context("Missing system mapping")?;
    let size = blocks::size_bytes(&mapped)
        .checked_sub(space)
        .and_then(|size| size.checked_sub(header))
        .context("Insufficient space")?;
    let current = member(device)?;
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
        member(device)?.size <= size,
        "File system still spans the relocation area"
    );
    Ok(())
}

fn encrypt_source(
    partition: &Path,
    uuid: &str,
    space: u64,
    deployment: &str,
    key: &Secret,
) -> Result<()> {
    fs::File::options()
        .read(true)
        .custom_flags(libc::O_EXCL)
        .open(partition)
        .context("System partition in use")?;
    if luks::read(partition, None, 0)?.is_none() {
        ensure!(
            blocks::mount_at(home::STATE).is_none(),
            "Volume already mounted"
        );
        crate::paths::ensure_private(home::STATE)?;
        Tool::new("mount")
            .args(["-t", "btrfs", "-o", "nosuid,nodev,noexec"])
            .arg(partition)
            .arg(home::STATE)
            .status()?;
        let result = shrink(
            partition,
            space,
            crate::drives::room::HEADER_ROOM,
            Some(deployment),
        );
        Tool::new("umount").arg(home::STATE).status()?;
        result?;
        crate::disk::encrypting::start(partition, key, Some(uuid))?;
    }
    let header = startup::metadata(partition)?;
    ensure!(header.uuid == uuid, "Different encryption request");
    if let Some(direction) = header.reencrypting {
        ensure!(
            direction == luks::Direction::Encrypt,
            "Unexpected encryption operation"
        );
        reencrypt(partition, key)?;
    }
    let finished = startup::metadata(partition)?;
    ensure!(
        finished.uuid == uuid
            && finished.reencrypting.is_none()
            && finished.keyslots == [0]
            && keys::opens_slot(partition, 0, key),
        "Cannot verify encrypted partition"
    );
    if !finished.has(luks::RECOVERY) {
        keys::add_recovery_token(partition, 0)?;
    }
    verify_source(&startup::metadata(partition)?)?;
    home::with_recovery(partition, key, || {
        shrink(
            Path::new("/dev/mapper/luft-machine"),
            space,
            0,
            Some(deployment),
        )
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
    let partition = adjacent(system)?;
    let mut published = fs::File::options()
        .read(true)
        .custom_flags(libc::O_EXCL)
        .open(system)?;
    let size = blocks::size_bytes(&name);
    ensure!(
        luft_meet::resize::deployment_sha256(&sha256(&mut published, size)?) == digest,
        "Public system verification failed"
    );
    let machine = blocks::kernel_name(&partition).context("Missing machine partition")?;
    ensure!(
        blocks::holders(&machine).is_empty(),
        "Machine partition in use"
    );
    verify_source(&startup::metadata(&partition)?)?;
    let key = keys::recovery_key(typed)?;
    home::with_recovery(&partition, &key, || {
        member(Path::new("/dev/mapper/luft-machine"))?;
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
    if header.reencrypting.is_none()
        && (header.has(luks::TPM2) && !header.slots_of(luks::TPM2).is_empty()
            || !header.passphrase_slots().is_empty())
    {
        let slot = account::verify_recovery(&device, &key)?;
        Tool::new("cryptsetup")
            .args([
                "reencrypt",
                "--batch-mode",
                "--key-file",
                "-",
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
        reencrypt(&device, &key)?;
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
