mod accounts;
mod nightly;
mod people;
mod room;
mod sign_in;

use std::fmt;
use std::fs::{self, File};
use std::io::Read;
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use anyhow::{Context, Result, bail, ensure};
use clap::Parser;
use luft_variant::policy;
use serde_json::Value;
use sha2::{Digest, Sha256};

const REPOSITORY: &str = "ghcr.io/lantharos/luft";
const POLICY: &str = include_str!("../../../../image/files/etc/containers/policy.json");
const STAGE: &str = include_str!("../../../stage.sh");

#[derive(Parser)]
#[command(about = "Prepare the signed public system on local storage")]
enum Stage {
    /// Download and stage a verified system
    Prepare(Args),
    /// Require the transition before an existing installation can sign in
    Gate,
    /// Authenticate and stage the running nightly from the login screen
    SignIn,
    #[command(hide = true)]
    Accounts { state: PathBuf, root: PathBuf },
    #[command(hide = true)]
    Reflink {
        source: PathBuf,
        offset: u64,
        length: u64,
        target: PathBuf,
    },
}

#[derive(clap::Args)]
struct Args {
    /// Root of the existing system file system
    mount: PathBuf,
    /// Update channel and hardware variant to keep after migration
    #[arg(long)]
    tag: String,
    /// Exact image manifest selected by the updater
    #[arg(long)]
    digest: String,
    #[arg(long)]
    space_mib: u64,
}

/// What keeps the upgrade from being prepared until someone does something
/// about it.
#[derive(Debug)]
enum Obstacle {
    Update,
    Offline,
    Space(u64),
}

impl fmt::Display for Obstacle {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Self::Update => f.write_str("Restart to finish the pending update first"),
            Self::Offline => f.write_str("Not connected to the internet"),
            Self::Space(gigabytes) => write!(f, "{gigabytes} GB more have to be free"),
        }
    }
}

/// Whether NetworkManager found out that the internet can't be reached from
/// here, or only through a page to sign in at first.
fn offline() -> Result<bool> {
    let output = Command::new("/usr/bin/busctl")
        .args([
            "call",
            "org.freedesktop.NetworkManager",
            "/org/freedesktop/NetworkManager",
            "org.freedesktop.NetworkManager",
            "CheckConnectivity",
        ])
        .output()?;
    Ok(matches!(
        output.stdout.as_slice(),
        b"u 1\n" | b"u 2\n" | b"u 3\n"
    ))
}

fn fetch(args: &Args, work: &Path) -> Result<PathBuf> {
    let hash = args
        .digest
        .strip_prefix("sha256:")
        .context("Expected a SHA-256 manifest digest")?;
    ensure!(
        hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit()),
        "Invalid manifest digest"
    );
    let source = format!("{REPOSITORY}@{}", args.digest);
    let rules = policy::strict(&serde_json::from_str(POLICY)?, REPOSITORY)?;
    let policy = work.join("policy.json");
    fs::write(&policy, serde_json::to_vec(&rules)?)?;
    let output = work.join("system.oci");
    let destination = format!(
        "oci-archive:{}",
        output.to_str().context("Invalid archive path")?
    );
    let digest = work.join("manifest");
    let status = Command::new("/usr/bin/skopeo")
        .stdin(Stdio::null())
        .arg("--policy")
        .arg(policy)
        .args([
            "copy",
            "--preserve-digests",
            "--remove-signatures",
            "--digestfile",
        ])
        .arg(&digest)
        .arg(format!("docker://{source}"))
        .arg(&destination)
        .status()?;
    if !status.success() && offline()? {
        bail!(Obstacle::Offline);
    }
    ensure!(
        status.success() && fs::read_to_string(digest)?.trim() == args.digest,
        "Could not verify the selected Luft image"
    );
    let inspect = Command::new("/usr/bin/skopeo")
        .args(["inspect", "--config"])
        .arg(destination)
        .output()?;
    ensure!(
        inspect.status.success(),
        "Cannot inspect the verified system"
    );
    let config: Value = serde_json::from_slice(&inspect.stdout)?;
    let layouts = config
        .pointer("/config/Labels/com.lantharos.storage-layouts")
        .and_then(Value::as_str)
        .context("Missing storage support label")?;
    ensure!(
        layouts
            .split_ascii_whitespace()
            .any(|name| name == "account-v2"),
        "The selected system cannot open encrypted homes"
    );
    Ok(output)
}

fn check_mount(mount: &Path) -> Result<()> {
    let volume = Command::new("/usr/bin/findmnt")
        .args(["-nro", "FSTYPE,FSROOT,SOURCE", "--mountpoint"])
        .arg(mount)
        .output()?;
    let line = std::str::from_utf8(&volume.stdout)?.trim();
    let source = line
        .strip_prefix("btrfs / ")
        .context("Expected a Btrfs system mount")?;
    let kind = Command::new("/usr/bin/lsblk")
        .args(["-ndro", "TYPE", source])
        .output()?;
    ensure!(
        volume.status.success()
            && kind.status.success()
            && matches!(kind.stdout.as_slice(), b"crypt\n" | b"part\n"),
        "Expected a local system partition"
    );
    for name in [
        "public.img",
        "startup.img",
        "luft-accounts",
        "luft-next-start",
    ] {
        ensure!(
            !mount.join(name).try_exists()?,
            "Finish the pending storage change first"
        );
    }
    ensure!(
        luft_meet::resize::external_power()?,
        "Connect the computer to power before preparing storage"
    );
    Ok(())
}

fn network_profiles(mount: &Path, work: &Path) -> Result<PathBuf> {
    let source = Path::new("/etc/NetworkManager/system-connections");
    let active = Path::new("/etc").metadata()?;
    ensure!(
        active.dev() == mount.metadata()?.dev(),
        "The mounted system does not own this configuration"
    );
    let dest = mount.join("state/os/default/etc/NetworkManager");
    ensure!(!dest.try_exists()?, "Network profiles were already staged");
    let temp = work.join("NetworkManager");
    fs::create_dir(&temp)?;
    let profiles = temp.join("system-connections");
    fs::DirBuilder::new().mode(0o700).create(&profiles)?;
    if source.try_exists()? {
        for entry in fs::read_dir(source)? {
            let file = entry?;
            let path = file.path();
            let info = path.symlink_metadata()?;
            if !info.is_file() || info.uid() != 0 || info.mode() & 0o077 != 0 {
                continue;
            }
            ensure!(
                info.dev() == active.dev(),
                "Expected a private network profile"
            );
            let output = profiles.join(file.file_name());
            ensure!(
                Command::new("/usr/bin/cp")
                    .args(["-a", "--reflink=always", "--"])
                    .arg(&path)
                    .arg(&output)
                    .status()?
                    .success(),
                "Could not save network settings"
            );
        }
    }
    let parent = dest.parent().unwrap();
    fs::create_dir_all(parent)?;
    ensure!(
        parent.canonicalize()? == parent,
        "Unexpected network state directory"
    );
    Ok(dest)
}

fn reflink(source: &Path, offset: u64, length: u64, target: &Path) -> Result<()> {
    use std::os::fd::AsRawFd;
    use std::os::unix::fs::OpenOptionsExt;

    #[repr(C)]
    struct FileCloneRange {
        src_fd: i64,
        src_offset: u64,
        src_length: u64,
        dest_offset: u64,
    }
    const FICLONERANGE: libc::c_ulong = 0x4020_940d;

    let src = File::open(source)?;
    let dst = File::options()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(target)?;
    let range = FileCloneRange {
        src_fd: src.as_raw_fd() as i64,
        src_offset: offset,
        src_length: length,
        dest_offset: 0,
    };
    let ret = unsafe { libc::ioctl(dst.as_raw_fd(), FICLONERANGE as _, &range) };
    ensure!(
        ret == 0,
        "Reflink failed: {}",
        std::io::Error::last_os_error()
    );
    Ok(())
}

fn main() -> Result<()> {
    ensure!(
        unsafe { libc::geteuid() } == 0,
        "Requires administrator access"
    );
    let args = match Stage::parse() {
        Stage::Prepare(args) => args,
        Stage::SignIn => return sign_in::serve(),
        Stage::Gate => return sign_in::gate(),
        Stage::Accounts { state, root } => return accounts::register(&state, &root),
        Stage::Reflink {
            source,
            offset,
            length,
            target,
        } => return reflink(&source, offset, length, &target),
    };
    stage(args)
}

fn stage(args: Args) -> Result<()> {
    ensure!(
        (20 * 1024..=999999).contains(&args.space_mib)
            && (1..=128).contains(&args.tag.len())
            && args
                .tag
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b)),
        "Invalid deployment size or channel"
    );
    let mount = args.mount.canonicalize()?;
    let info = mount.metadata()?;
    ensure!(
        info.is_dir()
            && info.uid() == 0
            && info.mode() & 0o022 == 0
            && !mount.as_os_str().as_encoded_bytes().contains(&b':'),
        "Expected a private staging location"
    );
    check_mount(&mount)?;
    let work = tempfile::Builder::new()
        .prefix(".luft-stage-")
        .tempdir_in(&mount)?;
    let archive = fetch(&args, work.path())?;
    let profiles = network_profiles(&mount, work.path())?;
    let mut hash = Sha256::new();
    let mut file = File::open(&archive)?;
    let mut buffer = vec![0; 1024 * 1024];
    loop {
        let bytes = file.read(&mut buffer)?;
        if bytes == 0 {
            break;
        }
        hash.update(&buffer[..bytes]);
    }
    let digest = luft_meet::resize::deployment_sha256(&hash.finalize().into());
    let status = Command::new("/usr/bin/bash")
        .stdin(Stdio::null())
        .args(["-c", STAGE, "luft-stage"])
        .arg(&mount)
        .arg(args.space_mib.to_string())
        .arg(archive)
        .arg(digest)
        .arg(format!("{REPOSITORY}:{}", args.tag))
        .arg(std::env::current_exe()?)
        .status()?;
    ensure!(status.success(), "Could not prepare the public deployment");
    fs::rename(work.path().join("NetworkManager"), &profiles)?;
    File::open(profiles.parent().unwrap())?.sync_all()?;
    Ok(())
}
