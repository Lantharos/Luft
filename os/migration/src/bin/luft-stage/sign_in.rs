use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::os::fd::{AsFd, AsRawFd};
use std::os::unix::fs::{DirBuilderExt, MetadataExt};
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};

use anyhow::{Context, Result, bail, ensure};
use luft_meet::handoff::Role;
use luft_migration::startup::REASON;
use luft_sign_in_wire::{self as wire, Migration, Preparation, Secret};
use luft_storage::unclaimed::WaitingFor;
use rustix::fs::{Mode, OFlags, open, openat};
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

use super::people::{self, HOMES};
use super::{Args, Obstacle, accounts, download, nightly, own, stage};

pub(super) const ROOT: &str = "/sysroot";
const STAGED: &str = "staged";
const QUEUED: &str = "queued";
/// What the staged system takes up besides the partition it moves to.
const UNPACKED: u64 = 6 << 30;
/// How large the public system partition is, like after an installation, and where that doesn't
/// leave enough room for the homes.
const PUBLIC: u64 = 32 << 30;
const LEAST_PUBLIC: u64 = 20 << 30;
/// Where trustd notes that the disk's recovery key is of the older kind.
const OLDER_KEY: &str = "/var/lib/trustd/recovery-key-older-kind";

struct Drive {
    system: PathBuf,
    plain: bool,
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
    let mut rows = devices.lines().peekable();
    let plain = rows.next_if(|line| line.starts_with("crypt ")).is_none();
    let Some(partition) = rows.next().and_then(|line| line.strip_prefix("part ")) else {
        ensure!(plain, "Missing system partition");
        return Ok(None);
    };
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
    if plain
        && !entries.lines().any(|row| {
            row.split_once(' ').is_some_and(|(path, guid)| {
                Path::new(path) == system && guid == luft_meet::resize::ROOT_TYPE
            })
        })
    {
        return Ok(None);
    }
    let candidates: Vec<_> = entries
        .lines()
        .filter_map(|row| {
            let (path, guid) = row.split_once(' ')?;
            (guid == Role::Start.partition_type()).then(|| PathBuf::from(path))
        })
        .collect();
    let efi = match candidates.as_slice() {
        [efi] => efi.clone(),
        _ => luft_migration::startup::boot_partition()?.canonicalize()?,
    };
    Ok(Some(Drive { system, efi, plain }))
}

/// Keeps everyone from signing in until the upgrade is done. When it can't be asked for, they sign
/// in as before.
pub(super) fn gate() -> Result<()> {
    let result = close();
    if result.is_err() && Path::new(wire::GATE).try_exists()? {
        fs::remove_dir_all(wire::GATE)?;
    }
    result
}

fn close() -> Result<()> {
    if Path::new(ROOT).join("luft-accounts").try_exists()?
        || WaitingFor::running().is_some()
        || !Path::new(ROOT).join(HOMES).is_dir()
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
    let request = wire::read(&mut socket)?;
    if Path::new(wire::GATE).join(QUEUED).try_exists()? {
        wire::write(&mut socket, &Preparation::Ready)?;
        return Ok(());
    }
    let result = match request {
        Migration::Check(user) => check().and_then(|()| people::register(&user, None)),
        Migration::Enroll(user, digest) => people::register(&user, Some(digest)),
        Migration::Forget(user) => people::forget(&user),
        Migration::Settings => own::left_out::list().map(Preparation::LeftOut),
        Migration::Prepare {
            user,
            personal,
            disk,
        } => prepare(&mut socket, &user, &personal, disk.as_ref()),
        Migration::Later => return postpone(),
    }
    .and_then(|state| {
        if matches!(state, Preparation::Enrolled) && drive()?.context("Missing installation")?.plain
        {
            Ok(Preparation::Unencrypted)
        } else {
            Ok(state)
        }
    })
    .unwrap_or_else(|error| {
        eprintln!("Cannot prepare storage: {error:#}");
        match error.downcast_ref() {
            Some(Obstacle::Update) => Preparation::Update,
            Some(Obstacle::Offline) => Preparation::Offline,
            Some(Obstacle::OlderKey) => Preparation::OlderKey,
            Some(Obstacle::Unsupported) => Preparation::Unsupported,
            None => Preparation::Failed,
        }
    });
    wire::write(&mut socket, &result)?;
    Ok(())
}

/// The staged system holds the accounts and services as they were, and those can change once
/// someone signs in, so it's made again the next time.
fn postpone() -> Result<()> {
    match fs::remove_file(Path::new(wire::GATE).join(STAGED)) {
        Err(error) if error.kind() != ErrorKind::NotFound => return Err(error.into()),
        _ => (),
    }
    let state = Path::new(ROOT);
    if own::brought(state)? {
        writable()?;
        own::take_back(state)?;
    }
    Ok(())
}

fn writable() -> Result<()> {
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
    Ok(())
}

/// Says once that the last attempt ended before anything moved, and takes back the room it made at
/// the end of the file system.
fn stopped() -> Result<()> {
    let reason = match fs::read_to_string(REASON) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(()),
        reason => reason?,
    };
    writable()?;
    ensure!(
        Command::new("/usr/bin/btrfs")
            .args(["filesystem", "resize", "--enqueue", "max", ROOT])
            .status()?
            .success(),
        "Cannot give the file system its room back"
    );
    fs::remove_file(REASON)?;
    bail!("The upgrade stopped before it started: {reason}")
}

/// Finds what keeps this computer from being upgraded before anyone saves a key for it.
fn check() -> Result<()> {
    stopped()?;
    let drive = drive()?.context("Missing installation")?;
    if !drive.plain && Path::new(OLDER_KEY).try_exists()? {
        bail!(Obstacle::OlderKey);
    }
    luft_migration::offline::check_drive(&drive.efi, &drive.system, LEAST_PUBLIC)
        .and_then(|()| accounts::check())
        .context(Obstacle::Unsupported)
}

/// How many bytes more have to be free for something that takes up `needed`.
fn lacking(needed: u64) -> Result<u64> {
    let volume = rustix::fs::statvfs(ROOT)?;
    Ok(needed.saturating_sub(volume.f_frsize * volume.f_bavail))
}

fn prepare_workspace(mount: &Path) -> Result<()> {
    for entry in fs::read_dir(mount)? {
        let entry = entry?;
        let name = entry.file_name();
        if [".staging.", ".luft-stage-"]
            .iter()
            .any(|left| name.as_encoded_bytes().starts_with(left.as_bytes()))
            && entry.file_type()?.is_dir()
        {
            fs::remove_dir_all(entry.path())?;
        }
    }
    let marker = mount.join(".luft-stage-owner");
    let network = mount.join("state/os/default/etc/NetworkManager");
    let outputs = [mount.join("public.img"), mount.join("startup.img"), network];
    if marker.try_exists()? {
        let info = marker.symlink_metadata()?;
        ensure!(
            info.is_file()
                && info.uid() == 0
                && info.mode() & 0o077 == 0
                && fs::read(&marker)? == b"luft-stage-v1",
            "Invalid staging marker"
        );
        for path in outputs {
            if path.try_exists()? {
                if path.symlink_metadata()?.is_dir() {
                    fs::remove_dir_all(path)?;
                } else {
                    fs::remove_file(path)?;
                }
            }
        }
    } else {
        for path in outputs {
            ensure!(!path.try_exists()?, "Staging location already in use");
        }
        let mut file = File::create_new(marker)?;
        file.write_all(b"luft-stage-v1")?;
        file.sync_all()?;
        File::open(mount)?.sync_all()?;
    }
    Ok(())
}

/// Keeps the computer from going to sleep, also when its lid is closed, until this is dropped.
struct Awake {
    _held: Option<Child>,
}

impl Awake {
    fn keep() -> Self {
        let held = Command::new("/usr/bin/systemd-inhibit")
            .args([
                "--what=sleep:handle-lid-switch",
                "--who=Luft",
                "--why=Preparing the upgrade",
                "/usr/bin/cat",
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .spawn()
            .inspect_err(|error| eprintln!("The computer may go to sleep: {error}"))
            .ok();
        Self { _held: held }
    }
}

/// Deletes a home's search index, which is large and made again. Nothing in the way there is
/// followed out of the home.
fn forget_search(home: &Path) -> std::io::Result<()> {
    let flags = OFlags::DIRECTORY | OFlags::NOFOLLOW | OFlags::CLOEXEC;
    let mut folder = open(home, flags, Mode::empty())?;
    for name in [".cache", "kestrel"] {
        folder = openat(&folder, name, flags, Mode::empty())?;
    }
    fs::remove_dir_all(format!("/proc/self/fd/{}/search", folder.as_raw_fd()))
}

/// Lets the upgrade go on after the restart without anyone there to type their keys.
fn carry_keys(keys: &[&Secret]) -> Result<()> {
    let keys: Vec<_> = keys.iter().map(|key| key.expose()).collect();
    ensure!(
        invoke(
            Command::new("/usr/bin/trustctl")
                .args(["encryption", "keep-upgrade-keys"])
                .arg(keys.len().to_string()),
            &Zeroizing::new(keys.join(&b'\n')),
        )?,
        "The keys have to be typed again after the restart"
    );
    Ok(())
}

fn opens(drive: &Drive, key: &Secret) -> Result<bool> {
    ensure!(
        key.len() < 256 && !key.expose().contains(&b'\n'),
        "Invalid disk key"
    );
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
    invoke(&mut verify, key.expose())
}

fn prepare(
    socket: &mut UnixStream,
    user: &str,
    personal: &Secret,
    disk: Option<&Secret>,
) -> Result<Preparation> {
    let gate = Path::new(wire::GATE);
    let lock = File::open(gate)?;
    lock.try_lock()?;
    if !luft_meet::resize::external_power()? {
        return Ok(Preparation::Power);
    }
    let _awake = Awake::keep();
    let people::Keys {
        saved: people,
        missing,
    } = people::keys()?;
    if !missing.is_empty() {
        return Ok(Preparation::Waiting(missing));
    }
    if people.get(user) != Some(&Sha256::digest(personal.expose()).into()) {
        return Ok(Preparation::WrongKey);
    }
    let drive = drive()?.context("Missing installation")?;
    let key = if drive.plain {
        personal
    } else {
        match disk {
            Some(key) if opens(&drive, key)? => key,
            _ => return Ok(Preparation::WrongKey),
        }
    };
    let running = nightly::running()?;
    let mount = Path::new(ROOT);
    writable()?;
    for name in people.keys() {
        if let Err(error) = forget_search(&mount.join(HOMES).join(name))
            && error.kind() != ErrorKind::NotFound
        {
            eprintln!("The search index of {name} moves along: {error}");
        }
    }
    let header = if drive.plain {
        luft_meet::resize::LUKS_HEADER_ROOM
    } else {
        0
    };
    let homes = super::room::measure(people.keys())?;
    let staged = gate.join(STAGED);
    let image = mount.join("public.img");
    let ready = staged.try_exists()?;
    let held = download::held(mount)?;
    let giving_up =
        |size| size + luft_meet::resize::LUKS_HEADER_ROOM + luft_migration::offline::SHRINKING;
    let setting_up = |size| giving_up(size) + UNPACKED - held;
    let size = if ready {
        let info = image.symlink_metadata()?;
        ensure!(
            info.is_file() && info.uid() == 0 && fs::read_to_string(&staged)? == running.digest,
            "Staged system changed"
        );
        info.len()
    } else if homes.missing(PUBLIC + header) == 0
        && lacking(setting_up(PUBLIC))? == 0
        && luft_migration::offline::check_drive(&drive.efi, &drive.system, PUBLIC).is_ok()
    {
        PUBLIC
    } else {
        LEAST_PUBLIC
    };
    let missing = homes.missing(size + header).max(lacking(if ready {
        giving_up(size)
    } else {
        setting_up(size)
    })?);
    if missing > 0 {
        let gigabytes = missing.div_ceil(super::room::GIGABYTE);
        eprintln!("{gigabytes} GB more have to be free for the upgrade");
        return Ok(Preparation::Space(gigabytes));
    }
    luft_migration::offline::ensure_idle(&drive.efi)?;
    if !ready {
        prepare_workspace(mount)?;
        let args = Args {
            mount: mount.to_owned(),
            tag: running.tag,
            digest: running.digest.clone(),
            space_mib: size >> 20,
        };
        stage(args, &mut |percent| {
            Ok(wire::write(socket, &Preparation::Downloading(percent))?)
        })?;
        fs::remove_file(mount.join("startup.img"))?;
        fs::write(staged, running.digest)?;
    }
    wire::write(socket, &Preparation::Downloading(100))?;
    let enrollment = gate.join("enroll");
    fs::write(&enrollment, serde_json::to_vec(&people)?)?;
    let mut authorize = Command::new("/usr/libexec/luft-migration");
    authorize
        .arg("--boot")
        .arg(drive.efi)
        .arg("authorize")
        .arg(drive.system)
        .arg(image)
        .arg("--enroll")
        .arg(enrollment);
    if drive.plain {
        authorize.arg("--encrypt").arg(user);
    }
    ensure!(
        invoke(&mut authorize, key.expose())?,
        "Cannot queue the upgrade"
    );
    let known: &[_] = if drive.plain {
        &[personal]
    } else {
        &[key, personal]
    };
    if let Err(error) = carry_keys(known) {
        eprintln!("{error:#}");
    }
    File::create_new(gate.join(QUEUED))?;
    Ok(Preparation::Ready)
}
