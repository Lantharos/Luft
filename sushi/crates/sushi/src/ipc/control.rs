use std::io::{self, BufRead, BufReader, Write};
use std::mem::MaybeUninit;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::str::FromStr;
use std::time::{Duration, Instant};

use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::fs::inotify::{self, CreateFlags, WatchFlags};

pub const RUNTIME_DIR: &str = "/run/sushi";
pub const SOCKET: &str = "/run/sushi/control";
/// Exists while the splash holds the display.
pub const PID_FILE: &str = "/run/sushi/pid";
pub const FAILURE: &str = "/run/sushi/failure";
/// Exists while the versions in the boot menu can't start what's on the drive any more.
pub const NO_PREVIOUS: &str = "/run/luft-no-previous-version";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    Boot,
    Shutdown,
    Upgrade,
    Moving,
    Erasing,
}

impl Mode {
    pub fn name(self) -> &'static str {
        match self {
            Self::Boot => "boot-up",
            Self::Shutdown => "shutdown",
            Self::Upgrade => "system-upgrade",
            Self::Moving => "moving",
            Self::Erasing => "erasing",
        }
    }
}

impl FromStr for Mode {
    type Err = String;

    fn from_str(name: &str) -> Result<Self, Self::Err> {
        Ok(match name {
            "boot-up" => Self::Boot,
            "shutdown" | "reboot" => Self::Shutdown,
            "system-upgrade" => Self::Upgrade,
            "erasing" => Self::Erasing,
            _ => return Err(format!("{name} isn't something the splash can show")),
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KeyEnrollment {
    pub code: String,
    pub again: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Command {
    Deactivate,
    Quit,
    UpdateRoot(PathBuf),
    Show(Mode),
    Status,
    KeyEnrollmentNotice(Option<KeyEnrollment>),
    ShowNotice(PathBuf),
    ShowFailure(PathBuf),
    LoadDrivers,
    Moving(String),
    Step { number: u8, of: u8 },
    Progress(Option<u8>),
}

impl Command {
    pub fn parse(line: &str) -> Option<Self> {
        if let Some(name) = line.trim().strip_prefix("moving ") {
            return Some(Self::Moving(name.trim().to_owned()));
        }
        let mut words = line.split_whitespace();
        let command = match words.next()? {
            "deactivate" => Self::Deactivate,
            "quit" => Self::Quit,
            "update-root" => Self::UpdateRoot(PathBuf::from(words.next()?)),
            "show" => Self::Show(words.next()?.parse().ok()?),
            "status" => Self::Status,
            "load-drivers" => Self::LoadDrivers,
            "step" => Self::Step {
                number: words.next()?.parse().ok()?,
                of: words.next()?.parse().ok()?,
            },
            "progress" => Self::Progress(match words.next()? {
                "waiting" => None,
                value => Some(value.parse().ok().filter(|percent| *percent <= 100)?),
            }),
            "notice" => match words.next()? {
                "key-enrollment" => Self::KeyEnrollmentNotice(Some(KeyEnrollment {
                    code: words
                        .next()
                        .filter(|code| code.bytes().all(|byte| byte.is_ascii_digit()))?
                        .to_owned(),
                    again: match words.next() {
                        Some("again") => true,
                        Some(_) => return None,
                        None => false,
                    },
                })),
                "clear" => Self::KeyEnrollmentNotice(None),
                "show" => Self::ShowNotice(PathBuf::from(words.next()?)),
                _ => return None,
            },
            "failure" => match words.next()? {
                "show" => Self::ShowFailure(PathBuf::from(words.next()?)),
                _ => return None,
            },
            _ => return None,
        };
        words.next().is_none().then_some(command)
    }

    pub fn encode(&self) -> String {
        match self {
            Self::Deactivate => "deactivate".into(),
            Self::Quit => "quit".into(),
            Self::UpdateRoot(root) => format!("update-root {}", root.display()),
            Self::Show(mode) => format!("show {}", mode.name()),
            Self::Status => "status".into(),
            Self::KeyEnrollmentNotice(Some(KeyEnrollment { code, again })) => format!(
                "notice key-enrollment {code}{}",
                if *again { " again" } else { "" }
            ),
            Self::KeyEnrollmentNotice(None) => "notice clear".into(),
            Self::ShowNotice(path) => format!("notice show {}", path.display()),
            Self::ShowFailure(path) => format!("failure show {}", path.display()),
            Self::LoadDrivers => "load-drivers".into(),
            Self::Moving(name) => format!("moving {name}"),
            Self::Step { number, of } => format!("step {number} {of}"),
            Self::Progress(Some(percent)) => format!("progress {percent}"),
            Self::Progress(None) => "progress waiting".into(),
        }
    }
}

pub fn send(command: &Command, timeout: Duration) -> io::Result<String> {
    exchange(command, Some(timeout))
}

pub fn send_and_wait(command: &Command) -> io::Result<String> {
    exchange(command, None)
}

fn exchange(command: &Command, timeout: Option<Duration>) -> io::Result<String> {
    let mut stream = UnixStream::connect(SOCKET)?;
    stream.set_read_timeout(timeout)?;
    stream.write_all(format!("{}\n", command.encode()).as_bytes())?;
    let mut reply = String::new();
    BufReader::new(stream).read_line(&mut reply)?;
    Ok(reply.trim_end().to_owned())
}

/// Waits until the splash let go of the display, or fails after `limit`.
pub fn wait_for_display(limit: Duration) -> io::Result<()> {
    let held = Path::new(PID_FILE);
    if !held.exists() {
        return Ok(());
    }
    let started = Instant::now();
    let watch = inotify::init(CreateFlags::CLOEXEC)?;
    inotify::add_watch(&watch, RUNTIME_DIR, WatchFlags::DELETE)?;
    while held.exists() {
        let left = Timespec::try_from(limit.saturating_sub(started.elapsed()))
            .map_err(io::Error::other)?;
        if poll(&mut [PollFd::new(&watch, PollFlags::IN)], Some(&left))? == 0 {
            return Err(io::ErrorKind::TimedOut.into());
        }
        inotify::Reader::new(&watch, &mut [MaybeUninit::uninit(); 512]).next()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn commands_round_trip() {
        for command in [
            Command::Deactivate,
            Command::Quit,
            Command::Status,
            Command::UpdateRoot("/sysroot".into()),
            Command::Show(Mode::Upgrade),
            Command::Show(Mode::Erasing),
            Command::KeyEnrollmentNotice(Some(KeyEnrollment {
                code: "48217730".into(),
                again: false,
            })),
            Command::KeyEnrollmentNotice(Some(KeyEnrollment {
                code: "48217730".into(),
                again: true,
            })),
            Command::KeyEnrollmentNotice(None),
            Command::ShowNotice("/run/luft-watchdog/notice".into()),
            Command::ShowFailure("/run/sushi/failure".into()),
            Command::LoadDrivers,
            Command::Moving("Samsung SSD 990 PRO".into()),
            Command::Step { number: 2, of: 6 },
            Command::Progress(Some(42)),
            Command::Progress(None),
        ] {
            assert_eq!(Command::parse(&command.encode()), Some(command));
        }
        assert_eq!(Command::parse("update-root"), None);
        assert_eq!(Command::parse("quit now"), None);
    }
}
