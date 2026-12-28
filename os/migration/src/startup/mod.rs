mod earlier;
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
use crate::offline::{Action, Partition, mounted, startup_images};
use crate::progress::{Step, Steps};
pub use earlier::EARLIER;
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
    loop {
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
        if let Reading::Key(key) = luft_recovery_key::read(&words) {
            return Ok(Zeroizing::new(key));
        }
    }
}

/// The keys that were typed when the upgrade was prepared. Without a TPM there are none, and
/// they're asked for again.
fn kept() -> Result<Vec<Words>> {
    let result = Command::new("/usr/bin/trustctl")
        .args(["encryption", "upgrade-keys"])
        .output()?;
    let lines = Zeroizing::new(result.stdout);
    Ok(lines
        .split(|byte| *byte == b'\n')
        .filter_map(|line| match luft_recovery_key::read(line) {
            Reading::Key(key) => Some(Zeroizing::new(key)),
            _ => None,
        })
        .collect())
}

fn forget() -> Result<()> {
    check(Command::new("/usr/bin/trustctl").args(["encryption", "forget-upgrade-keys"]))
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

fn keep_running(efi: &Path) -> Result<()> {
    let images = startup_images(&Partition::read(efi)?)?;
    mounted(efi, false, |path| {
        let esp = path.parent().context("Missing EFI folder")?;
        let Some(images) = &images else {
            return crate::entries::keep_running(&[esp]);
        };
        wait(images)?;
        mounted(images, false, |path| {
            let images = path.parent().context("Missing startup folder")?;
            crate::entries::keep_running(&[esp, images])
        })
    })
}

fn relocate(efi: &Path, ticket: &Ticket, key: &[u8], steps: Steps) -> Result<()> {
    let system = ticket.partition(false)?;
    let journal = mounted(efi, true, |path| {
        ticket.check_request(path)?;
        path.try_exists().map_err(Into::into)
    })?;
    let action = if journal {
        Action::Resume
    } else {
        wait(&system)?;
        keep_running(efi)?;
        fs::write(NO_PREVIOUS, "")?;
        Action::Begin {
            partition: system.clone(),
        }
    };
    crate::progress::with_key(efi, action, key, Some(steps), |_| Ok(()))?;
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

/// Works in the file system on the encrypted part of the drive.
fn within<T>(
    ticket: &Ticket,
    key: &[u8],
    writable: bool,
    work: impl FnOnce(&Path) -> Result<T>,
) -> Result<T> {
    let mapped = "/dev/mapper/luft-staged";
    let mut open = Command::new("/usr/bin/cryptsetup");
    open.args(["open", "--key-file", "-"]);
    let options = if writable {
        "nodev,nosuid,noexec"
    } else {
        open.arg("--readonly");
        "ro,rescue=nologreplay,nodev,nosuid,noexec"
    };
    pipe(open.arg(ticket.partition(true)?).arg("luft-staged"), &[key])?;
    let result = (|| {
        let folder = tempfile::tempdir_in("/run")?;
        check(
            Command::new("/usr/bin/mount")
                .args(["-t", "btrfs", "-o", options, mapped])
                .arg(folder.path()),
        )?;
        let result = work(folder.path());
        check(Command::new("/usr/bin/umount").arg(folder.path()))?;
        result
    })();
    check(Command::new("/usr/bin/cryptsetup").args(["close", "luft-staged"]))?;
    result
}

fn publish(efi: &Path, ticket: &Ticket, key: &[u8], steps: Steps) -> Result<()> {
    let partition = ticket.partition(false)?;
    within(ticket, key, false, |folder| {
        let action = Action::Publish {
            partition,
            image: folder.join("public.img"),
        };
        crate::progress::with_key(efi, action, key, Some(steps), |_| Ok(()))
    })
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
    if optional && Ticket::peek(&bytes)?.version != crate::entries::running()? {
        return stop::cancel(
            &efi,
            Some(&anyhow::anyhow!(
                "Another version of Luft started than the one that prepared the upgrade"
            )),
        );
    }
    let result = match stop::power(optional) {
        Ok(true) => begin(&efi, &bytes),
        Ok(false) => return stop::cancel(&efi, None),
        Err(error) => Err(error),
    };
    match &result {
        Err(reason) if optional && stop::untouched(&efi, &bytes)? => {
            stop::cancel(&efi, Some(reason))
        }
        _ => result,
    }
}

fn begin(efi: &Path, enrollment: &[u8]) -> Result<()> {
    let kept = kept()?;
    let (mut ticket, recovery, mut personal) = Ticket::unlock(enrollment, &kept)?;
    let boot = Partition::read(efi)?;
    let plan = ticket.plan(&boot)?;
    let mut keys = vec![recovery];
    for (user, expected) in &ticket.people {
        let theirs = |key: &Words| &<[u8; 32]>::from(Sha256::digest(&**key)) == expected;
        let mut key = personal
            .take_if(|_| ticket.is_admin(user))
            .or_else(|| kept.iter().find(|key| theirs(key)).cloned());
        while !key.as_ref().is_some_and(theirs) {
            key = Some(ask(Some(user))?);
        }
        keys.extend(key);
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
    let steps = Steps {
        encrypts: ticket.encrypts(),
    };
    if ticket.phase == Phase::Move {
        relocate(efi, ticket, recovery, steps)?;
        stop::power(false)?;
        publish(efi, ticket, recovery, steps)?;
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
        steps.start(Step::Check);
        pipe(
            Command::new("/usr/bin/trustctl")
                .args(["encryption", "release-deployment"])
                .arg(&system)
                .arg(luft_meet::resize::deployment_sha256(&plan.deployment)),
            &[recovery],
        )?;
        within(ticket, recovery, true, |folder| {
            if let Err(error) = earlier::clear(folder, ticket.version.as_deref()) {
                eprintln!("The system from before still takes up room: {error:#}");
            }
            Ok(())
        })?;
        ticket.accounts = Some(import::fingerprint(&system)?);
        ticket.phase = Phase::Import;
        mounted(efi, false, |path| ticket.save(path, recovery))?;
    }
    stop::power(false)?;
    import::finish(&system, ticket, keys, steps)?;
    mounted(efi, false, |path| {
        crate::offline::cleanup(path)?;
        ticket::remove(path)
    })?;
    if let Err(error) = forget() {
        eprintln!("{error:#}");
    }
    check(Command::new("/usr/bin/systemctl").args(["--no-block", "reboot"]))
}
