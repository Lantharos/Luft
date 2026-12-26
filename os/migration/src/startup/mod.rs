mod import;
mod stop;
mod ticket;

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use anyhow::{Context, Result, ensure};
use luft_recovery_key::Reading;
use sha2::{Digest, Sha256};
use sushi::ipc::control::NO_PREVIOUS;
use uuid::Uuid;
use zeroize::Zeroizing;

use crate::Relocation;
use crate::offline::{Action, Partition, mounted};
pub use stop::REASON;
use ticket::{Phase, Ticket};
pub(crate) use ticket::{queue, temporary};

type Words = Zeroizing<Vec<u8>>;

fn ask(user: Option<&str>) -> Result<Words> {
    let name = user.unwrap_or_default();
    let message = user.map_or_else(
        || "Enter the original disk recovery key".to_owned(),
        |name| format!("Enter the personal recovery key for {name}"),
    );
    let result = Command::new("/usr/bin/systemd-ask-password")
        .args([
            "--no-tty",
            "--timeout=0",
            "--id",
            &format!("luft:migration:{name}"),
            &message,
        ])
        .output()?;
    let words = Zeroizing::new(result.stdout);
    ensure!(result.status.success(), "Recovery cancelled");
    let Reading::Key(key) = luft_recovery_key::read(&words) else {
        anyhow::bail!("Invalid recovery key")
    };
    Ok(Zeroizing::new(key))
}

/// The EFI partition the computer started from.
pub fn boot_partition() -> Result<PathBuf> {
    let data = fs::read(
        "/sys/firmware/efi/efivars/LoaderDevicePartUUID-4a67b082-0a4c-41cf-b6c7-440b29bb8c4f",
    )?;
    let mut id = String::new();
    for pair in data
        .get(4..)
        .context("Missing EFI identifier")?
        .as_chunks::<2>()
        .0
    {
        let c = u16::from_le_bytes(*pair);
        if c == 0 {
            break;
        }
        id.push(char::from_u32(c.into()).context("Invalid EFI identifier")?);
    }
    let id = Uuid::parse_str(&id)?;
    let path = Path::new("/dev/disk/by-partuuid").join(id.to_string());
    wait(&path)?;
    Ok(path)
}

fn wait(device: &Path) -> Result<()> {
    check(
        Command::new("/usr/bin/udevadm")
            .args(["wait", "--timeout=30"])
            .arg(device),
    )
}

fn check(command: &mut Command) -> Result<()> {
    ensure!(
        command.status()?.success(),
        "{} failed",
        command.get_program().to_string_lossy()
    );
    Ok(())
}

fn pipe(command: &mut Command, keys: &[&[u8]]) -> Result<()> {
    crate::progress::waiting();
    let mut child = command.stdin(Stdio::piped()).spawn()?;
    let mut input = child.stdin.take().unwrap();
    let sent = keys.iter().enumerate().try_for_each(|(index, key)| {
        if index > 0 {
            input.write_all(b"\n")?;
        }
        input.write_all(key)
    });
    drop(input);
    let status = child.wait()?;
    sent?;
    ensure!(
        status.success(),
        "{} failed",
        command.get_program().to_string_lossy()
    );
    Ok(())
}

fn relocate(efi: &Path, ticket: &Ticket, key: &[u8]) -> Result<()> {
    let system = ticket.partition(false)?;
    let journal = mounted(efi, true, |path| {
        ticket.check_request(path)?;
        path.try_exists().map_err(Into::into)
    })?;
    let action = if journal {
        Action::Resume
    } else {
        wait(&system)?;
        mounted(efi, false, |path| {
            crate::entries::keep_running(path.parent().context("Missing EFI folder")?)
        })?;
        fs::write(NO_PREVIOUS, "")?;
        Action::Begin {
            partition: system.clone(),
        }
    };
    crate::progress::with_key(efi, action, key, |_| Ok(()))?;
    let boot = Partition::read(efi)?;
    let disk = Path::new("/dev").join(boot.parent.file_name().unwrap());
    check(
        Command::new("/usr/bin/blockdev")
            .arg("--rereadpt")
            .arg(disk),
    )?;
    wait(&system)?;
    wait(&ticket.partition(true)?)?;
    Ok(())
}

fn publish(efi: &Path, ticket: &Ticket, key: &[u8]) -> Result<()> {
    let mapped = "/dev/mapper/luft-staged";
    pipe(
        Command::new("/usr/bin/cryptsetup")
            .args(["open", "--readonly", "--key-file", "-"])
            .arg(ticket.partition(true)?)
            .arg("luft-staged"),
        &[key],
    )?;
    let result = (|| {
        let source = tempfile::tempdir_in("/run")?;
        check(
            Command::new("/usr/bin/mount")
                .args([
                    "-t",
                    "btrfs",
                    "-o",
                    "ro,rescue=nologreplay,nodev,nosuid,noexec",
                    mapped,
                ])
                .arg(source.path()),
        )?;
        let action = Action::Publish {
            partition: ticket.partition(false)?,
            image: source.path().join("public.img"),
        };
        let write = crate::progress::with_key(efi, action, key, |_| Ok(()));
        check(Command::new("/usr/bin/umount").arg(source.path()))?;
        write
    })();
    check(Command::new("/usr/bin/cryptsetup").args(["close", "luft-staged"]))?;
    result
}

pub fn run(boot: Option<PathBuf>) -> Result<()> {
    ensure!(
        Path::new("/etc/initrd-release").exists(),
        "Requires offline startup"
    );
    let efi = match boot {
        Some(path) => path,
        None => boot_partition()?,
    };
    let Some(bytes) = mounted(&efi, true, ticket::read)? else {
        return Ok(());
    };
    let optional = stop::untouched(&efi, &bytes)?;
    if !stop::power(optional)? {
        return stop::cancel(&efi, None);
    }
    let result = begin(&efi, &bytes);
    match &result {
        Err(reason) if optional && stop::untouched(&efi, &bytes)? => {
            stop::cancel(&efi, Some(reason))
        }
        _ => result,
    }
}

fn begin(efi: &Path, enrollment: &[u8]) -> Result<()> {
    let (mut ticket, recovery, mut personal) = Ticket::unlock(enrollment)?;
    let boot = Partition::read(efi)?;
    let plan = ticket.plan(&boot)?;
    let mut keys = vec![recovery];
    for (user, expected) in &ticket.people {
        loop {
            let key = match personal.take_if(|_| ticket.is_admin(user)) {
                Some(key) => key,
                None => ask(Some(user))?,
            };
            if &<[u8; 32]>::from(Sha256::digest(&*key)) == expected {
                keys.push(key);
                break;
            }
        }
    }
    crate::progress::show(|| upgrade(efi, &boot, &plan, &mut ticket, &keys))
}

fn upgrade(
    efi: &Path,
    boot: &Partition,
    plan: &Relocation,
    ticket: &mut Ticket,
    keys: &[Words],
) -> Result<()> {
    let recovery = &keys[0];
    if ticket.phase == Phase::Move {
        relocate(efi, ticket, recovery)?;
        stop::power(false)?;
        publish(efi, ticket, recovery)?;
        ticket.phase = Phase::Release;
        mounted(efi, false, |path| ticket.save(path, recovery))?;
    }
    let system = ticket.partition(false)?;
    wait(&system)?;
    wait(&ticket.partition(true)?)?;
    let target = Partition::read(&system)?;
    ensure!(target.parent == boot.parent, "System disk changed");
    plan.layout.check_target(&boot.disk(false)?, &target)?;
    if ticket.phase == Phase::Release {
        pipe(
            Command::new("/usr/bin/trustctl")
                .args(["encryption", "release-deployment"])
                .arg(&system)
                .arg(luft_meet::resize::deployment_sha256(&plan.deployment)),
            &[recovery],
        )?;
        ticket.accounts = Some(import::fingerprint(&system)?);
        ticket.phase = Phase::Import;
        mounted(efi, false, |path| ticket.save(path, recovery))?;
    }
    stop::power(false)?;
    import::finish(&system, ticket, keys)?;
    mounted(efi, false, |path| {
        crate::offline::cleanup(path)?;
        ticket::remove(path)
    })?;
    check(Command::new("/usr/bin/systemctl").args(["--no-block", "reboot"]))
}
