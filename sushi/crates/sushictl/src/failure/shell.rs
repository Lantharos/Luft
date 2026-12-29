use std::fs::OpenOptions;
use std::io::Write;
use std::os::fd::AsRawFd;
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use sushi::started;

use super::{disk, keys, splash, text, tpm};

const GREETING: &str = "\x1b[H\x1b[2JThis shell can change anything on this computer.\nType exit to go back to the Luft screen.\n";
const TPM_LOCKED: &str = "Until the next restart, the TPM keeps this computer's keys to itself,\nso signing in may ask for a recovery key.\n";
const NO_SHELL: &str = "A shell can't open here";
const UNKNOWN_DISK: &str =
    "Luft can't tell which disk it started from, so it can't check who is asking.";
const SILENT_TPM: &str = "The TPM didn't answer, and it has to before a shell may open.";
const KEY_OF_LOST_DISK: &str =
    "A disk that was unlocked is gone and its key is still in memory. Restart the computer.";
const KEYS_IN_MEMORY: &str =
    "Luft couldn't clear the keys it keeps in memory, and it has to before a shell may open.";
const VT_ACTIVATE: libc::c_ulong = 0x5606;
const VT_WAITACTIVE: libc::c_ulong = 0x5607;
const FIRST_CONSOLE: libc::c_int = 1;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Reach {
    StartupImage,
    BeforeSignIn,
    AfterSignIn,
}

enum Gate {
    Password,
    Open,
    Closed,
}

impl Reach {
    fn now(in_initrd: bool) -> Self {
        if in_initrd {
            Self::StartupImage
        } else if keys::someone_signed_in() {
            Self::AfterSignIn
        } else {
            Self::BeforeSignIn
        }
    }
}

fn root_has_password() -> bool {
    std::fs::read_to_string("/etc/shadow")
        .unwrap_or_default()
        .lines()
        .find_map(|line| line.strip_prefix("root:"))
        .and_then(|rest| rest.split(':').next())
        .is_some_and(|hash| !hash.is_empty() && !hash.starts_with(['!', '*']))
}

fn presence_proven() -> bool {
    std::env::var("SYSTEMD_SULOGIN_FORCE")
        .is_ok_and(|value| matches!(value.as_str(), "1" | "yes" | "true" | "on"))
}

impl Gate {
    fn at(reach: Reach) -> Self {
        if reach == Reach::AfterSignIn && root_has_password() {
            Self::Password
        } else if reach == Reach::StartupImage
            || presence_proven()
            || disk::root_is_known()
            || started::from_stick()
        {
            Self::Open
        } else {
            Self::Closed
        }
    }
}

fn first_console() -> Option<PathBuf> {
    let consoles = OpenOptions::new().write(true).open("/dev/tty0").ok()?;
    unsafe {
        libc::ioctl(consoles.as_raw_fd(), VT_ACTIVATE, FIRST_CONSOLE);
        libc::ioctl(consoles.as_raw_fd(), VT_WAITACTIVE, FIRST_CONSOLE);
    }
    Some(PathBuf::from("/dev/tty1"))
}

fn login_shell() -> Command {
    let program = ["/bin/bash", "/bin/sh"]
        .into_iter()
        .find(|program| Path::new(program).exists())
        .unwrap_or("/bin/sh");
    let mut shell = Command::new(program);
    shell.arg0(format!("-{}", program.rsplit('/').next().unwrap_or("sh")));
    shell
}

fn greet(console: &Path, tpm_locked: bool) -> std::io::Result<()> {
    let mut console = OpenOptions::new().write(true).open(console)?;
    console.write_all(GREETING.as_bytes())?;
    if tpm_locked {
        console.write_all(TPM_LOCKED.as_bytes())?;
    }
    console.write_all(b"\n")
}

fn refuse(on_splash: bool, why: &str) {
    if !on_splash || !splash::tell(NO_SHELL, why) {
        text::tell(NO_SHELL, why);
    }
}

fn attach(command: &mut Command, console: &Path) -> std::io::Result<()> {
    let open = || OpenOptions::new().read(true).write(true).open(console);
    command.stdin(open()?).stdout(open()?).stderr(open()?);
    unsafe {
        command.pre_exec(|| {
            libc::setsid();
            libc::ioctl(std::io::stdin().as_raw_fd(), libc::TIOCSCTTY, 1);
            Ok(())
        });
    }
    Ok(())
}

fn sulogin(console: &Path) -> Command {
    let name = console.file_name().unwrap_or_default().to_string_lossy();
    let mut start = Command::new("systemctl");
    start.args(["start", &format!("sushi-shell@{name}.service")]);
    start
}

fn console(on_splash: bool) -> Option<PathBuf> {
    if !on_splash {
        return Some(PathBuf::from("/dev/console"));
    }
    splash::leave();
    first_console()
}

fn lock(reach: Reach, gate: &Gate) -> std::io::Result<()> {
    match (reach, gate) {
        (Reach::AfterSignIn, Gate::Password) => return Ok(()),
        (Reach::AfterSignIn, _) => return keys::forget_credentials(),
        (Reach::BeforeSignIn, _) => disk::stop_writing(),
        (Reach::StartupImage, _) => {}
    }
    disk::close_unlocked()?;
    keys::forget_all()
}

pub fn open(on_splash: bool, in_initrd: bool) {
    if !in_initrd && !disk::forget_keys_of_lost_disks() {
        return refuse(on_splash, KEY_OF_LOST_DISK);
    }
    let reach = Reach::now(in_initrd);
    let gate = Gate::at(reach);
    if matches!(gate, Gate::Closed) {
        return refuse(on_splash, UNKNOWN_DISK);
    }
    let tpm_locked = !matches!(gate, Gate::Password)
        && match tpm::stop_unlocking() {
            Ok(stopped) => stopped,
            Err(error) => {
                eprintln!("Couldn't keep the TPM from unlocking for the shell: {error}");
                return refuse(on_splash, SILENT_TPM);
            }
        };
    if let Err(error) = lock(reach, &gate) {
        eprintln!("Couldn't clear the keys kept in memory for the shell: {error}");
        return refuse(on_splash, KEYS_IN_MEMORY);
    }
    let Some(console) = console(on_splash) else {
        eprintln!("There's no console to open the shell on");
        return;
    };
    let _ = greet(&console, tpm_locked);
    let mut shell = if in_initrd {
        login_shell()
    } else {
        sulogin(&console)
    };
    if in_initrd
        && on_splash
        && let Err(error) = attach(&mut shell, &console)
    {
        eprintln!("Couldn't open the console for the shell: {error}");
        return;
    }
    if let Err(error) = shell.status() {
        eprintln!("Couldn't start the shell: {error}");
    }
}
