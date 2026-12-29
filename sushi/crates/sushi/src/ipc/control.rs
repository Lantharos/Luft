use std::io::{self, BufRead, BufReader, Write};
use std::mem::MaybeUninit;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::str::FromStr;
use std::time::{Duration, Instant};

use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::fs::inotify::{self, CreateFlags, WatchFlags};

use super::password::Secret;

pub const RUNTIME_DIR: &str = "/run/sushi";
pub const SOCKET: &str = "/run/sushi/control";
/// Exists while the splash holds the display.
pub const PID_FILE: &str = "/run/sushi/pid";
pub const MENU: &str = "/run/sushi/menu";
pub const QUESTION: &str = "/run/sushi/question";

const NO_DISPLAY: &str = "no display";
const BACK: &str = "back";
const CHOSE: &str = "choice ";
const TYPED: &str = "typed ";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    Boot,
    Shutdown,
    Erasing,
}

impl Mode {
    pub fn name(self) -> &'static str {
        match self {
            Self::Boot => "boot-up",
            Self::Shutdown => "shutdown",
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
    ShowMenu(PathBuf),
    ShowQuestion(PathBuf),
    LoadDrivers,
}

impl Command {
    pub fn parse(line: &str) -> Option<Self> {
        let mut words = line.split_whitespace();
        let command = match words.next()? {
            "deactivate" => Self::Deactivate,
            "quit" => Self::Quit,
            "update-root" => Self::UpdateRoot(PathBuf::from(words.next()?)),
            "show" => Self::Show(words.next()?.parse().ok()?),
            "status" => Self::Status,
            "load-drivers" => Self::LoadDrivers,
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
            "menu" => match words.next()? {
                "show" => Self::ShowMenu(PathBuf::from(words.next()?)),
                _ => return None,
            },
            "question" => match words.next()? {
                "show" => Self::ShowQuestion(PathBuf::from(words.next()?)),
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
            Self::ShowMenu(path) => format!("menu show {}", path.display()),
            Self::ShowQuestion(path) => format!("question show {}", path.display()),
            Self::LoadDrivers => "load-drivers".into(),
        }
    }
}

/// What someone answered to a menu or question on the splash.
pub enum Answer {
    Chose(String),
    Typed(Secret),
    Back,
    NoDisplay,
}

impl Answer {
    fn parse(mut reply: Secret) -> io::Result<Self> {
        if reply.strip_prefix(TYPED) {
            return Ok(Self::Typed(reply));
        }
        Ok(match reply.text() {
            BACK => Self::Back,
            NO_DISPLAY => Self::NoDisplay,
            text => Self::Chose(
                text.strip_prefix(CHOSE)
                    .ok_or_else(|| io::Error::other(text.to_owned()))?
                    .to_owned(),
            ),
        })
    }

    pub fn send(&self, mut stream: &UnixStream) -> io::Result<()> {
        match self {
            Self::Chose(id) => write!(stream, "{CHOSE}{id}")?,
            Self::Typed(secret) => {
                stream.write_all(TYPED.as_bytes())?;
                stream.write_all(secret.bytes())?;
            }
            Self::Back => stream.write_all(BACK.as_bytes())?,
            Self::NoDisplay => stream.write_all(NO_DISPLAY.as_bytes())?,
        }
        stream.write_all(b"\n")
    }
}

fn request(command: &Command, timeout: Option<Duration>) -> io::Result<UnixStream> {
    let mut stream = UnixStream::connect(SOCKET)?;
    stream.set_read_timeout(timeout)?;
    stream.write_all(format!("{}\n", command.encode()).as_bytes())?;
    Ok(stream)
}

pub fn send(command: &Command, timeout: Duration) -> io::Result<String> {
    let mut reply = String::new();
    BufReader::new(request(command, Some(timeout))?).read_line(&mut reply)?;
    Ok(reply.trim_end().to_owned())
}

/// Shows a menu or question and waits for as long as it takes someone to answer.
pub fn ask(command: &Command) -> io::Result<Answer> {
    Answer::parse(Secret::read_line(request(command, None)?)?)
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
            Command::ShowMenu(MENU.into()),
            Command::ShowQuestion(QUESTION.into()),
            Command::LoadDrivers,
        ] {
            assert_eq!(Command::parse(&command.encode()), Some(command));
        }
        assert_eq!(Command::parse("update-root"), None);
        assert_eq!(Command::parse("quit now"), None);
    }
}
