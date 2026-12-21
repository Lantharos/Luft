use std::fs::{self, File, OpenOptions};
use std::io::{IsTerminal, Read, Write};
use std::os::unix::fs::{FileTypeExt, MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use anyhow::{Context, Result, ensure};
use uuid::Uuid;
use zeroize::Zeroizing;

use super::{BLOCK, Relocation, Stage, TAG_SIZE, authenticate};

const EFI: &str = "/run/luft-relocation";
const JOURNAL: &str = "luft-relocation";

#[derive(clap::Subcommand)]
pub enum Action {
    /// Prepare Btrfs, persist the journal on EFI and move the volume
    Begin {
        partition: PathBuf,
        /// Existing LUKS UUID
        uuid: Uuid,
        #[arg(long)]
        space_mib: u64,
        /// Digest of the staged public file system, required to publish it
        #[arg(long, value_parser = parse_digest)]
        deployment_sha256: Option<[u8; 32]>,
    },
    /// Continue from the authenticated EFI journal
    Resume,
    /// Write the verified public file system to the new partition
    Publish { partition: PathBuf, image: PathBuf },
}

pub fn parse_digest(text: &str) -> Result<[u8; 32]> {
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

struct Source {
    deployment: [u8; 32],
    partition: PathBuf,
    uuid: Uuid,
    space_mib: u64,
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

fn prepare(boot: &Partition, source: Source, recovery: &[u8], journal: &Path) -> Result<()> {
    ensure!(
        !journal.try_exists()?,
        "A relocation journal already exists"
    );
    let partition = Partition::read(&source.partition)?;
    ensure!(boot.parent == partition.parent, "Different system disk");
    let sector = number(&boot.parent, "queue/logical_block_size")? as usize;
    let state = Uuid::parse_str(fs::read_to_string("/proc/sys/kernel/random/uuid")?.trim())?;
    let shift = source
        .space_mib
        .checked_mul(1 << 20)
        .context("Invalid size")?;
    let mut disk = boot.disk(false)?;
    let plan = Relocation::snapshot(
        &mut disk,
        sector,
        &partition,
        state,
        shift,
        source.deployment,
    )?;
    plan.layout.check_boot(boot)?;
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
        .arg(&source.partition)
        .arg(source.uuid.to_string())
        .arg("--space-mib")
        .arg(source.space_mib.to_string());
    if source.deployment != [0; 32] {
        command
            .arg("--deployment-sha256")
            .arg(luft_meet::resize::deployment_sha256(&source.deployment));
    }
    let mut child = command.stdin(Stdio::piped()).spawn()?;
    let sent = child.stdin.take().unwrap().write_all(recovery);
    let status = child.wait()?;
    sent?;
    ensure!(status.success(), "Cannot prepare encrypted storage");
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
        Path::new("/etc/initrd-release").try_exists()?,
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
    if let Action::Begin {
        ref partition,
        uuid,
        space_mib,
        deployment_sha256,
    } = action
    {
        let source = Source {
            partition: partition.clone(),
            uuid,
            space_mib,
            deployment: deployment_sha256.unwrap_or_default(),
        };
        mounted(efi, false, |journal| {
            prepare(&boot, source, &recovery, journal)
        })?;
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
    let mut disk = boot.disk(!matches!(action, Action::Publish { .. }))?;
    let (plan, hashes) = Relocation::verified(&mut disk, &boot, &record, &recovery)?;
    if let Action::Publish { partition, image } = action {
        let output = OpenOptions::new()
            .read(true)
            .write(true)
            .custom_flags(libc::O_EXCL | libc::O_DIRECT)
            .open(&partition)?;
        let target = Partition::from_node(output.metadata()?)?;
        ensure!(target.parent == boot.parent, "Different system disk");
        plan.layout.check_target(&disk, &target)?;
        plan.publish(&output, &image, progress)
    } else {
        plan.relocate(&disk, hashes, progress)
    }
}
