//! A terminal on a thread of its own, between the program in it and the window.

mod running;

use std::io;
use std::os::fd::OwnedFd;
use std::process::Command;
use std::sync::mpsc::{self, Sender, SyncSender};
use std::sync::{Arc, OnceLock};
use std::thread;
use std::time::Duration;

use adler::App;
use libghostty_vt::error::Result;
use rustix::event::{EventfdFlags, eventfd};

use super::engine::{Engine, Look, Size};
use super::shell::pty::{Foreground, Pty};
use super::status::Report;
pub use running::Running;

/// How long a program waits for the clipboard, which the window has to get from another one.
const CLIPBOARD: Duration = Duration::from_secs(1);

/// How much the person has of a terminal.
#[adler::data]
pub struct Sight {
    visible: bool,
    /// Whether it's the one that is typed in.
    focused: bool,
    /// Whether it is in front of them.
    seen: bool,
}

type Ask = Box<dyn FnOnce(&mut Running) -> Result<()> + Send>;

pub enum Message {
    Ask(Ask),
    Close,
}

pub struct Session {
    queue: Sender<Message>,
    clipboard: SyncSender<String>,
    wake: Arc<OwnedFd>,
    foreground: Arc<OnceLock<Foreground>>,
}

impl Session {
    /// Starts what `command` makes, which can take its time.
    pub fn start(
        id: u32,
        command: impl FnOnce() -> Command + Send + 'static,
        size: Size,
        look: Arc<Look>,
        app: App,
        report: Report,
    ) -> io::Result<Self> {
        let wake = Arc::new(eventfd(0, EventfdFlags::CLOEXEC | EventfdFlags::NONBLOCK)?);
        let (queue, messages) = mpsc::channel();
        let (clipboard, given) = mpsc::sync_channel(1);
        let foreground = Arc::new(OnceLock::new());
        let (woken, started) = (wake.clone(), foreground.clone());
        thread::Builder::new()
            .name(format!("terminal {id}"))
            .spawn(move || {
                let pty = match Pty::start(command(), size) {
                    Ok(pty) => pty,
                    Err(error) => return report.failed(id, error.to_string()),
                };
                let _ = started.set(pty.foreground());
                let asked = report.clone();
                let read_clipboard = Box::new(move || {
                    while given.try_recv().is_ok() {}
                    asked.ask_clipboard(id);
                    given.recv_timeout(CLIPBOARD).ok()
                });
                let ran = Engine::new(size, look, read_clipboard).and_then(|engine| {
                    let mut running = Running::new(id, pty, engine, app, report);
                    let ran = running.run(&woken, &messages);
                    running.end();
                    ran
                });
                if let Err(error) = ran {
                    eprintln!("Terminal {id} stopped: {error}");
                }
            })?;
        Ok(Self {
            queue,
            clipboard,
            wake,
            foreground,
        })
    }

    /// Does something to the terminal, after all that was asked before.
    pub fn ask(&self, ask: impl FnOnce(&mut Running) -> Result<()> + Send + 'static) {
        self.send(Message::Ask(Box::new(ask)));
    }

    /// Hands over the text on the clipboard, unless nobody waits for it any more.
    pub fn give_clipboard(&self, text: String) {
        let _ = self.clipboard.try_send(text);
    }

    /// The name of the program that runs in the terminal, unless it's the shell.
    pub fn program(&self) -> Option<String> {
        self.foreground.get()?.name()
    }

    fn send(&self, message: Message) {
        if self.queue.send(message).is_ok() {
            let _ = rustix::io::write(&*self.wake, &1_u64.to_ne_bytes());
        }
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        self.send(Message::Close);
    }
}
