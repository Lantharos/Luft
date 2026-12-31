use std::fs::OpenOptions;
use std::io;
use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use super::menu::MenuFile;
use super::question::QuestionFile;
use crate::ipc::control::{self, Answer, Command as Request};
use crate::ipc::password::Secret;

const ANSWER_WAIT: Duration = Duration::from_secs(1);
const START_WAIT: Duration = Duration::from_secs(5);
const QUIT_WAIT: Duration = Duration::from_secs(5);

fn answers() -> bool {
    control::send(&Request::Status, ANSWER_WAIT).is_ok()
}

fn answers_soon(daemon: &mut Child) -> bool {
    let started = Instant::now();
    while started.elapsed() < START_WAIT {
        if answers() {
            return true;
        }
        if !matches!(daemon.try_wait(), Ok(None)) {
            return false;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    false
}

fn spawn() -> io::Result<Child> {
    let log = OpenOptions::new()
        .write(true)
        .open("/dev/kmsg")
        .map_or_else(|_| Stdio::null(), Stdio::from);
    let mut daemon = Command::new("sushid");
    daemon
        .arg0("@sushid")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(log);
    unsafe {
        daemon.pre_exec(|| {
            libc::setsid();
            Ok(())
        });
    }
    daemon.spawn()
}

fn start() -> bool {
    if answers() {
        return true;
    }
    let _ = Command::new("systemctl")
        .args(["start", "sushi.service"])
        .stderr(Stdio::null())
        .status();
    answers() || spawn().is_ok_and(|mut daemon| answers_soon(&mut daemon))
}

fn ask(file: &str, contents: String, request: fn(&Path) -> Request) -> io::Result<Answer> {
    if !start() {
        return Err(io::Error::other("the splash didn't start"));
    }
    let path = Path::new(file);
    std::fs::write(path, contents)?;
    let answer = control::ask(&request(path));
    let _ = std::fs::remove_file(path);
    if matches!(answer, Ok(Answer::NoDisplay)) {
        leave();
    }
    answer
}

fn unexpected() -> io::Error {
    io::Error::other("the splash can't ask now")
}

pub fn choose(menu: &MenuFile) -> io::Result<String> {
    let request = |path: &Path| Request::ShowMenu(path.into());
    match ask(control::MENU, menu.encode(), request)? {
        Answer::Chose(id) => Ok(id),
        _ => Err(unexpected()),
    }
}

pub fn answer(question: &QuestionFile) -> io::Result<Option<Secret>> {
    let request = |path: &Path| Request::ShowQuestion(path.into());
    match ask(control::QUESTION, question.encode(), request)? {
        Answer::Typed(secret) => Ok(Some(secret)),
        Answer::Back => Ok(None),
        _ => Err(unexpected()),
    }
}

/// Closes the splash and leaves the console to whatever runs next.
pub fn leave() {
    let _ = control::send(&Request::Quit, QUIT_WAIT);
}
