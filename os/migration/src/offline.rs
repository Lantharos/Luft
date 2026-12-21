use std::fs::{self, File, OpenOptions};
use std::io::{IsTerminal, Read, Write};
use std::os::unix::fs::{FileTypeExt, MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use anyhow::{Context, Result, ensure};
use hmac::Mac;
use uuid::Uuid;
use zeroize::Zeroizing;

use super::{BLOCK, Relocation, Stage, TAG_SIZE, authenticate};

const EFI: &str = "/run/luft-relocation";
const JOURNAL: &str = "luft-relocation";

#[derive(clap::Subcommand)]
pub enum Action {
    /// Bind an offline request to this disk and write it to standard output
    Authorize {
        partition: PathBuf,
        /// Existing LUKS UUID
        uuid: Uuid,
        #[arg(long)]
        space_mib: u64,
        /// Digest of the staged public file system, required to publish it
        #[arg(long, value_parser = parse_digest)]
        deployment_sha256: [u8; 32],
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

fn parse_digest(text: &str) -> Result<[u8; 32]> {
    ensure!(
        text.len() == 64 && text.is_ascii(),
        "Expected a SHA-256 digest"
    );
    let mut digest = [0; 32];
    for (i, byte) in digest.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&text[i * 2..i * 2 + 2], 16)?;
    }
    ensure!(digest != [0; 32], "Empty deployment digest");
    Ok(digest)
}

pub(super) struct Partition {
    pub index: usize,
    pub start: u64,
    pub size: u64,
    parent: PathBuf,
}

fn number(path: &Path, field: &str) -> Result<u64> {
    Ok(fs::read_to_string(path.join(field))?.trim().parse()?)
}

impl Partition {
    fn read(device: &Path) -> Result<Self> {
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

    fn disk(&self, exclusive: bool) -> Result<File> {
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

fn mounted<T>(boot: &Path, read_only: bool, task: impl FnOnce(&Path) -> Result<T>) -> Result<T> {
    let path = Path::new(EFI);
    let mode = if read_only { "ro" } else { "rw" };
    let options = format!("{mode},nosuid,noexec,nodev,umask=0077");
    fs::create_dir(path)?;
    let mounted = Command::new("mount")
        .args(["-t", "vfat", "-o", &options])
        .arg(boot)
        .arg(path)
        .status();
    if !mounted.as_ref().is_ok_and(|status| status.success()) {
        fs::remove_dir(path)?;
        anyhow::bail!("Cannot mount EFI ({})", mounted?);
    }
    let result = task(&path.join(JOURNAL));
    ensure!(
        Command::new("umount").arg(path).status()?.success(),
        "EFI is busy"
    );
    fs::remove_dir(path)?;
    result
}

fn authorize(
    boot: &Partition,
    device: &Path,
    uuid: Uuid,
    space_mib: u64,
    deployment: [u8; 32],
    recovery: &[u8],
) -> Result<()> {
    ensure!(
        !std::io::stdout().is_terminal(),
        "Redirect the request to a file"
    );
    let partition = Partition::read(device)?;
    ensure!(boot.parent == partition.parent, "Different system disk");
    let sector = number(&boot.parent, "queue/logical_block_size")? as usize;
    let state = Uuid::parse_str(fs::read_to_string("/proc/sys/kernel/random/uuid")?.trim())?;
    let shift = space_mib.checked_mul(1 << 20).context("Invalid size")?;
    let mut disk = boot.disk(false)?;
    let plan = Relocation::snapshot(&mut disk, sector, &partition, state, shift, deployment)?;
    plan.layout.check_boot(boot)?;
    let mut request = uuid.as_bytes().to_vec();
    request.extend_from_slice(&plan.prefix);
    let tag = super::request_mac(recovery, &request)?
        .finalize()
        .into_bytes();
    request.extend_from_slice(&tag);
    std::io::stdout().lock().write_all(&request)?;
    Ok(())
}

fn execute(mut command: Command, recovery: &[u8]) -> Result<()> {
    let mut child = command.stdin(Stdio::piped()).spawn()?;
    let sent = child.stdin.take().unwrap().write_all(recovery);
    let status = child.wait()?;
    sent?;
    ensure!(status.success(), "Storage operation failed");
    Ok(())
}

fn prepare(boot: &Partition, device: &Path, recovery: &[u8], journal: &Path) -> Result<()> {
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
    let mut command = Command::new("trustctl");
    command
        .args(["encryption", "prepare-relocation"])
        .arg(device)
        .arg(uuid.to_string())
        .arg("--space-mib")
        .arg((plan.shift >> 20).to_string())
        .arg("--deployment-sha256")
        .arg(luft_meet::resize::deployment_sha256(&plan.deployment));
    execute(command, recovery)?;
    let record = plan.prepare(&disk, recovery)?;
    file.write_all(&record)?;
    file.sync_all()?;
    drop(file);
    fs::rename(temp, journal)?;
    File::open(EFI)?.sync_all()?;
    Ok(())
}

pub(super) fn run(
    efi: &Path,
    action: Action,
    progress: impl FnMut(Stage) -> Result<()>,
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
    authenticate(&recovery, &[])?;
    match &action {
        Action::Authorize {
            partition,
            uuid,
            space_mib,
            deployment_sha256,
        } => {
            return authorize(
                &boot,
                partition,
                *uuid,
                *space_mib,
                *deployment_sha256,
                &recovery,
            );
        }
        Action::Begin { partition } => {
            if !mounted(efi, true, |journal| Ok(journal.try_exists()?))? {
                mounted(efi, false, |journal| {
                    prepare(&boot, partition, &recovery, journal)
                })?;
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
    let (plan, hashes) = Relocation::verified(&mut disk, &boot, &record, &recovery)?;
    let (partition, image) = match action {
        Action::Publish { partition, image } => (partition, Some(image)),
        Action::Release { partition } => (partition, None),
        Action::Begin { .. } | Action::Resume => return plan.relocate(&disk, hashes, progress),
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
    let mut command = Command::new("trustctl");
    command
        .args(["encryption", "release-deployment"])
        .arg(&partition)
        .arg(luft_meet::resize::deployment_sha256(&plan.deployment));
    execute(command, &recovery)
}
