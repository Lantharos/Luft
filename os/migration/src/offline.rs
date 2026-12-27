use std::fs::{self, File, OpenOptions};
use std::io::{IsTerminal, Read, Write};
use std::os::unix::fs::{FileTypeExt, MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use anyhow::{Context, Result, ensure};
use hmac::Mac;
use sha2::{Digest, Sha256};
use uuid::Uuid;
use zeroize::Zeroizing;

use super::layout::Layout;
use super::{BLOCK, Relocation, Stage, TAG_SIZE, authenticate};

const JOURNAL: &str = "luft-relocation";

pub const SHRINKING: u64 = 4 << 30;

#[derive(clap::Subcommand)]
pub enum Action {
    /// Authenticate the installation and save the staged deployment request on EFI
    Authorize {
        partition: PathBuf,
        image: PathBuf,
        #[arg(long)]
        enroll: Option<PathBuf>,
        /// Encrypt a dedicated Btrfs installation using this administrator's confirmed key
        #[arg(long, requires = "enroll")]
        encrypt: Option<String>,
    },
    /// Start or resume the authorized move on this disk
    Begin { partition: PathBuf },
    /// Continue from the authenticated EFI journal
    Resume,
    /// Write the verified public file system to the new partition
    Publish { partition: PathBuf, image: PathBuf },
    /// Verify the published partition and free the staged copy on the machine volume
    Release { partition: PathBuf },
}

pub(super) struct Partition {
    pub index: usize,
    pub start: u64,
    pub size: u64,
    pub(super) parent: PathBuf,
}

fn number(path: &Path, field: &str) -> Result<u64> {
    Ok(fs::read_to_string(path.join(field))?.trim().parse()?)
}

impl Partition {
    pub(super) fn read(device: &Path) -> Result<Self> {
        Self::from_node(fs::metadata(device)?)
    }

    fn from_node(node: fs::Metadata) -> Result<Self> {
        ensure!(
            node.file_type().is_block_device(),
            "Expected a block device"
        );
        let major = libc::major(node.rdev());
        let minor = libc::minor(node.rdev());
        let path = fs::canonicalize(format!("/sys/dev/block/{major}:{minor}"))?;
        Ok(Self {
            index: usize::try_from(number(&path, "partition")?)?
                .checked_sub(1)
                .context("Invalid partition")?,
            start: number(&path, "start")? * 512,
            size: number(&path, "size")? * 512,
            parent: path.parent().context("Missing parent device")?.to_owned(),
        })
    }

    pub(super) fn disk(&self, exclusive: bool) -> Result<File> {
        let device = Path::new("/dev").join(self.parent.file_name().context("Missing disk")?);
        let file = OpenOptions::new()
            .read(true)
            .write(exclusive)
            .custom_flags(libc::O_DIRECT | if exclusive { libc::O_EXCL } else { 0 })
            .open(device)?;
        let node = file.metadata()?;
        let dev = format!("{}:{}", libc::major(node.rdev()), libc::minor(node.rdev()));
        ensure!(
            node.file_type().is_block_device()
                && fs::read_to_string(self.parent.join("dev"))?.trim() == dev,
            "Disk changed"
        );
        Ok(file)
    }
}

pub(super) fn startup_images(boot: &Partition) -> Result<Option<PathBuf>> {
    let sector = number(&boot.parent, "queue/logical_block_size")? as usize;
    let table = Layout::snapshot(&boot.disk(false)?, sector)?;
    Ok(Layout::startup(&table, sector)?
        .map(|id| Path::new("/dev/disk/by-partuuid").join(id.to_string())))
}

pub(super) fn mounted<T>(
    boot: &Path,
    read_only: bool,
    task: impl FnOnce(&Path) -> Result<T>,
) -> Result<T> {
    let dir = tempfile::tempdir_in("/run")?;
    let path = dir.path();
    let mode = if read_only { "ro" } else { "rw" };
    let options = format!("{mode},nosuid,noexec,nodev,umask=0077");
    let status = Command::new("/usr/bin/mount")
        .args(["-t", "vfat", "-o", &options])
        .arg(boot)
        .arg(path)
        .status()?;
    ensure!(status.success(), "Cannot mount EFI ({status})");
    let result = task(&path.join(JOURNAL));
    ensure!(
        Command::new("/usr/bin/umount")
            .arg(path)
            .status()?
            .success(),
        "EFI is busy"
    );
    result
}

fn idle(journal: &Path) -> Result<()> {
    ensure!(
        !journal.try_exists()? && !journal.with_file_name("luft-enroll").try_exists()?,
        "A relocation is already in progress"
    );
    Ok(())
}

pub fn ensure_idle(efi: &Path) -> Result<()> {
    mounted(efi, false, idle)
}

/// Whether the drive is laid out in a way that leaves room for the new system at its front.
pub fn check_drive(efi: &Path, device: &Path, shift: u64) -> Result<()> {
    let boot = Partition::read(efi)?;
    let partition = Partition::read(device)?;
    ensure!(boot.parent == partition.parent, "Different system disk");
    let sector = number(&boot.parent, "queue/logical_block_size")? as usize;
    let mut disk = boot.disk(false)?;
    Relocation::snapshot(
        &mut disk,
        sector,
        &partition,
        random_uuid()?,
        shift,
        [0; 32],
    )?
    .layout
    .check_boot(&boot)
}

fn random_uuid() -> Result<Uuid> {
    Ok(Uuid::parse_str(
        fs::read_to_string("/proc/sys/kernel/random/uuid")?.trim(),
    )?)
}

fn authorize(
    efi: &Path,
    boot: &Partition,
    device: &Path,
    image: &Path,
    enroll: Option<&Path>,
    admin: Option<&str>,
    credential: &[u8],
) -> Result<()> {
    let mut input = File::options()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(image)?;
    let info = input.metadata()?;
    let shift = info.len();
    ensure!(
        info.is_file()
            && info.uid() == 0
            && info.nlink() == 1
            && info.mode() & 0o022 == 0
            && shift > 0
            && shift.is_multiple_of(1 << 20),
        "Expected a private staged deployment"
    );
    if enroll.is_some() {
        let stats = rustix::fs::fstatvfs(&input)?;
        let header = if admin.is_some() {
            luft_meet::resize::LUKS_HEADER_ROOM
        } else {
            0
        };
        ensure!(
            stats.f_frsize * stats.f_bavail > shift + header + SHRINKING,
            "Free more space before migration"
        );
    }
    let partition = Partition::read(device)?;
    ensure!(boot.parent == partition.parent, "Different system disk");
    let sector = number(&boot.parent, "queue/logical_block_size")? as usize;
    let state = random_uuid()?;
    let temporary;
    let (uuid, recovery) = if let Some(user) = admin {
        let output = Command::new("/usr/bin/blkid")
            .args(["-p", "-s", "TYPE", "-o", "value"])
            .arg(device)
            .output()?;
        ensure!(
            output.status.success() && output.stdout == b"btrfs\n",
            "Expected unencrypted Btrfs"
        );
        temporary = super::startup::temporary(user, credential)?;
        (random_uuid()?, temporary.as_slice())
    } else {
        let output = Command::new("/usr/bin/cryptsetup")
            .arg("luksUUID")
            .arg(device)
            .output()?;
        ensure!(
            output.status.success(),
            "Cannot read the encrypted system UUID"
        );
        let uuid = Uuid::parse_str(std::str::from_utf8(&output.stdout)?.trim())?;
        let mut verify = Command::new("/usr/bin/trustctl");
        verify
            .args(["encryption", "verify-relocation"])
            .arg(device)
            .arg(uuid.to_string());
        execute(verify, credential)?;
        (uuid, credential)
    };
    let mut hash = Sha256::new();
    let mut buffer = vec![0; 1024 * 1024];
    let mut remaining = shift;
    while remaining > 0 {
        input.read_exact(&mut buffer)?;
        hash.update(&buffer);
        remaining -= buffer.len() as u64;
    }
    let deployment = hash.finalize().into();
    let mut disk = boot.disk(false)?;
    let plan = Relocation::snapshot(&mut disk, sector, &partition, state, shift, deployment)?;
    plan.layout.check_boot(boot)?;
    let mut request = uuid.as_bytes().to_vec();
    request.extend_from_slice(&plan.prefix);
    request.push(u8::from(admin.is_some()));
    let tag = super::request_mac(recovery, &request)?
        .finalize()
        .into_bytes();
    request.extend_from_slice(&tag);
    mounted(efi, false, |journal| {
        idle(journal)?;
        let target = journal.with_file_name("luft-request");
        let temp = target.with_extension("tmp");
        let mut file = File::create(&temp)?;
        file.write_all(&request)?;
        file.sync_all()?;
        drop(file);
        fs::rename(temp, &target)?;
        File::open(target.parent().unwrap())?.sync_all()?;
        ensure!(
            fs::read(&target)? == request,
            "Cannot verify the migration request"
        );
        if let Some(path) = enroll {
            super::startup::queue(
                journal,
                &request,
                path,
                recovery,
                admin.map(|user| (user, credential)),
            )?;
        }
        Ok(())
    })
}

fn execute(mut command: Command, recovery: &[u8]) -> Result<()> {
    let mut child = command.stdin(Stdio::piped()).spawn()?;
    let sent = child.stdin.take().unwrap().write_all(recovery);
    let status = child.wait()?;
    sent?;
    ensure!(status.success(), "Storage operation failed");
    Ok(())
}

fn prepare(
    boot: &Partition,
    device: &Path,
    recovery: &[u8],
    journal: &Path,
    progress: &mut impl FnMut(Stage) -> Result<()>,
) -> Result<()> {
    ensure!(
        !journal.try_exists()?,
        "A relocation journal already exists"
    );
    let partition = Partition::read(device)?;
    ensure!(boot.parent == partition.parent, "Different system disk");
    let mut request = Vec::new();
    File::open(journal.with_file_name("luft-request"))?
        .take(32768)
        .read_to_end(&mut request)?;
    ensure!(
        request.len() > TAG_SIZE + 16 && request.len() < 32768,
        "Invalid relocation request"
    );
    let (payload, tag) = request.split_at(request.len() - TAG_SIZE);
    super::request_mac(recovery, payload)?
        .verify_slice(tag)
        .map_err(|_| anyhow::anyhow!("Recovery key or relocation request does not match"))?;
    let (&encrypt, payload) = payload.split_last().context("Missing storage mode")?;
    ensure!(encrypt <= 1, "Invalid storage mode");
    let uuid = Uuid::from_slice(&payload[..16])?;
    let mut disk = boot.disk(false)?;
    let plan = Relocation::load(&mut disk, &payload[16..])?;
    plan.layout.check_boot(boot)?;
    plan.layout.check_original(&disk)?;
    ensure!(
        plan.layout.start == partition.start
            && plan.layout.size == partition.size
            && plan.layout.sector_size() == number(&boot.parent, "queue/logical_block_size")?,
        "Different system partition"
    );
    let temp = journal.with_extension("tmp");
    let mut file = File::options()
        .create(true)
        .write(true)
        .truncate(true)
        .open(&temp)?;
    let length = 4 + plan.prefix.len() as u64 + plan.length.div_ceil(BLOCK) * 32 + TAG_SIZE as u64;
    file.set_len(length)?;
    file.sync_all()?;
    let mut command = Command::new("/usr/bin/trustctl");
    command
        .args(["encryption", "prepare-relocation"])
        .arg(device)
        .arg(uuid.to_string())
        .arg("--space-mib")
        .arg((plan.shift >> 20).to_string())
        .arg("--deployment-sha256")
        .arg(luft_meet::resize::deployment_sha256(&plan.deployment));
    if encrypt == 1 {
        command.arg("--encrypt");
    }
    execute(command, recovery)?;
    let record = plan.prepare(&disk, recovery, progress)?;
    file.write_all(&record)?;
    file.sync_all()?;
    drop(file);
    fs::rename(temp, journal)?;
    File::open(journal.parent().unwrap())?.sync_all()?;
    Ok(())
}

pub(super) fn credential() -> Result<Zeroizing<Vec<u8>>> {
    let mut recovery = Zeroizing::new(Vec::with_capacity(256));
    ensure!(
        !std::io::stdin().is_terminal(),
        "Pipe the recovery key on standard input"
    );
    std::io::stdin().take(256).read_to_end(&mut recovery)?;
    ensure!(recovery.len() < 256, "Recovery key too long");
    if recovery.last() == Some(&b'\n') {
        recovery.pop();
    }
    ensure!(!recovery.contains(&b'\n'), "Expected one recovery key");
    Ok(recovery)
}

pub(super) fn run(
    efi: &Path,
    action: Action,
    recovery: &[u8],
    mut progress: impl FnMut(Stage) -> Result<()>,
) -> Result<()> {
    ensure!(
        matches!(action, Action::Authorize { .. })
            || Path::new("/etc/initrd-release").try_exists()?,
        "Requires offline startup"
    );
    let lock = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open("/run/luft-relocation.lock")?;
    lock.try_lock()?;
    let boot = Partition::read(efi)?;
    authenticate(recovery, &[])?;
    let mut fresh = false;
    match &action {
        Action::Authorize {
            partition,
            image,
            enroll,
            encrypt,
        } => {
            return authorize(
                efi,
                &boot,
                partition,
                image,
                enroll.as_deref(),
                encrypt.as_deref(),
                recovery,
            );
        }
        Action::Begin { partition } => {
            if !mounted(efi, true, |journal| Ok(journal.try_exists()?))? {
                mounted(efi, false, |journal| {
                    prepare(&boot, partition, recovery, journal, &mut progress)
                })?;
                fresh = true;
            }
        }
        Action::Resume | Action::Publish { .. } | Action::Release { .. } => {}
    }
    let record = mounted(efi, true, |journal| {
        let limit = (number(&boot.parent, "size")? * 512).div_ceil(BLOCK) * 32 + 32768;
        ensure!(
            fs::metadata(journal)?.len() <= limit,
            "Oversized relocation journal"
        );
        Ok(fs::read(journal)?)
    })?;
    ensure!(
        luft_meet::resize::external_power()?,
        "Connect the computer to power before moving storage"
    );
    let mut disk = boot.disk(matches!(action, Action::Resume | Action::Begin { .. }))?;
    let (plan, hashes) = Relocation::verified(&mut disk, &boot, &record, recovery)?;
    let (partition, image) = match action {
        Action::Publish { partition, image } => (partition, Some(image)),
        Action::Release { partition } => (partition, None),
        Action::Begin { .. } | Action::Resume => {
            return plan.relocate(&disk, hashes, fresh, progress);
        }
        Action::Authorize { .. } => unreachable!(),
    };
    let output = OpenOptions::new()
        .read(true)
        .write(image.is_some())
        .custom_flags(libc::O_DIRECT | if image.is_some() { libc::O_EXCL } else { 0 })
        .open(&partition)?;
    let target = Partition::from_node(output.metadata()?)?;
    ensure!(target.parent == boot.parent, "Different system disk");
    plan.layout.check_target(&disk, &target)?;
    if let Some(image) = image {
        return plan.publish(&output, &image, progress);
    }
    drop(output);
    let mut command = Command::new("/usr/bin/trustctl");
    command
        .args(["encryption", "release-deployment"])
        .arg(&partition)
        .arg(luft_meet::resize::deployment_sha256(&plan.deployment));
    execute(command, recovery)?;
    mounted(efi, false, cleanup)
}

pub(super) fn cleanup(journal: &Path) -> Result<()> {
    for name in [
        "luft-request",
        "luft-request.tmp",
        "luft-relocation.tmp",
        JOURNAL,
    ] {
        let path = journal.with_file_name(name);
        if path.try_exists()? {
            fs::remove_file(path)?;
        }
    }
    File::open(journal.parent().unwrap())?.sync_all()?;
    Ok(())
}
