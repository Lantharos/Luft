//! Windows that belong to one machine.

use std::os::unix::process::CommandExt;
use std::process::Command;

use adler::{App, Topic, command};
use rustix::process::{WaitOptions, wait};

const PROGRAM: &str = "/proc/self/exe";
const ALONE: &str = "--machine";
const LINGER: &str = "--linger";

/// The machine the window belongs to, when it isn't Terrarium's main one.
pub static ONLY: Topic<Option<String>> = Topic::new("only").from_setup();

/// A machine with a window of its own.
pub struct Alone {
    pub id: String,
    pub name: String,
}

pub fn alone() -> Option<Alone> {
    let mut arguments = std::env::args().skip(1);
    (arguments.next()? == ALONE).then_some(())?;
    Some(Alone {
        id: arguments.next()?,
        name: arguments.next()?,
    })
}

/// Opens a window for one machine. It has a program of its own, so it stays when this one closes.
#[command]
pub async fn pop_out(app: App, id: String, name: String) -> std::io::Result<()> {
    let mut window = tokio::process::Command::new(PROGRAM);
    window.args([ALONE, &id, &name]);
    if let Some(token) = app.activation_token().await {
        window.env("XDG_ACTIVATION_TOKEN", token);
    }
    let mut window = window.spawn()?;
    adler::spawn(async move { window.wait().await });
    Ok(())
}

pub fn lingers() -> bool {
    std::env::args().nth(1).is_some_and(|first| first == LINGER)
}

/// A sandbox ends with the program it started. While machines have windows of their own, something
/// small takes the place of this one, which lets go of everything it had.
pub fn linger() -> adler::Result {
    while let Ok(ended) = wait(WaitOptions::NOHANG) {
        if ended.is_none() {
            return Err(Command::new(PROGRAM).arg(LINGER).exec().into());
        }
    }
    Ok(())
}

pub fn wait_for_windows() {
    while wait(WaitOptions::empty()).is_ok() {}
}
