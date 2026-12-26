mod accounts;
mod download;
mod login_screen;
mod nightly;
mod own;
mod people;
mod room;
mod settings;
mod sign_in;

use std::fmt;
use std::fs::{self, File};
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use anyhow::{Context, Result, ensure};
use clap::Parser;

use download::Download;

const REPOSITORY: &str = "ghcr.io/lantharos/luft";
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
    /// The recovery key is of a kind the new layout can't use.
    OlderKey,
    /// Something about the drive or the accounts has to change first.
    Unsupported,
}

impl fmt::Display for Obstacle {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Self::Update => f.write_str("Restart to finish the pending update first"),
            Self::Offline => f.write_str("Not connected to the internet"),
            Self::OlderKey => f.write_str("Replace the older recovery key first"),
            Self::Unsupported => f.write_str("This computer can't be upgraded as it is"),
        }
    }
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
        Stage::Accounts { state, root } => {
            let next = accounts::register(&state, &root)?;
            settings::carry_state(
                &state.join(login_screen::VAR),
                &root.join(login_screen::VAR),
            )?;
            login_screen::carry(&state, &root)?;
            return own::carry(&next, &state.join(own::VAR));
        }
        Stage::Reflink {
            source,
            offset,
            length,
            target,
        } => return reflink(&source, offset, length, &target),
    };
    stage(args, &mut |_| Ok(()))
}

fn stage(args: Args, progress: &mut dyn FnMut(u8) -> Result<()>) -> Result<()> {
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
    let download = Download::open(&mount, &args.digest)?;
    download.fetch(&args, work.path(), progress)?;
    let profiles = network_profiles(&mount, work.path())?;
    let status = Command::new("/usr/bin/bash")
        .stdin(Stdio::null())
        .args(["-c", STAGE, "luft-stage"])
        .arg(&mount)
        .arg(args.space_mib.to_string())
        .arg(download.reference())
        .arg(format!("{REPOSITORY}:{}", args.tag))
        .arg(std::env::current_exe()?)
        .status()?;
    ensure!(status.success(), "Could not prepare the public deployment");
    download.remove()?;
    fs::rename(work.path().join("NetworkManager"), &profiles)?;
    File::open(profiles.parent().unwrap())?.sync_all()?;
    Ok(())
}
