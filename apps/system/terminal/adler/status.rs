//! What the window knows about each terminal.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use libghostty_vt::error::Result;
use serde::Serialize;

use super::engine::{Engine, Finished, Happening, Pinned, Progress};
use super::notice::{self, Notice};
use crate::Sender;

/// How long a command runs before its end is worth a mark on its tab.
const NOTABLE: Duration = Duration::from_secs(3);
/// How long a command runs before its end is worth a notification.
const LONG: Duration = Duration::from_secs(10);

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Alert {
    Done,
    Failed,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Command {
    text: String,
    /// When it started, in milliseconds, and how many it took once it's done.
    started: u64,
    took: Option<u64>,
}

impl From<Pinned> for Command {
    fn from(pinned: Pinned) -> Self {
        let started = pinned
            .started
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap_or_default();
        Self {
            text: pinned.text,
            started: started.as_millis() as u64,
            took: pinned.took.map(|took| took.as_millis() as u64),
        }
    }
}

/// What a terminal says about itself.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    title: String,
    directory: Option<String>,
    running: bool,
    /// How much is done out of one, or less than nothing for a program that doesn't say.
    progress: Option<f32>,
    takes_mouse: bool,
    bracketed: bool,
    blinks: bool,
    selected: Option<String>,
    link: Option<String>,
    found: Option<(usize, usize)>,
    /// The row on top, how many are in sight, and how many there are.
    scroll: (u32, u32, u32),
    failed: Vec<u32>,
    pinned: Option<Command>,
}

impl Status {
    pub fn of(engine: &Engine, blinks: bool) -> Result<Self> {
        Ok(Self {
            title: engine.title()?,
            directory: engine.directory()?,
            running: engine.running(),
            progress: match engine.progress()? {
                Progress::None => None,
                Progress::Done(share) => Some(share),
                Progress::Busy => Some(-1.0),
            },
            takes_mouse: engine.takes_mouse()?,
            bracketed: engine.bracketed()?,
            blinks,
            selected: engine.selected().map(str::to_owned),
            link: engine.link().map(str::to_owned),
            found: engine.found(),
            scroll: engine.scroll()?,
            failed: engine.failed_commands()?,
            pinned: engine.pinned()?.map(Command::from),
        })
    }

    fn at_the_end(&self) -> bool {
        let (top, shown, total) = self.scroll;
        top + shown >= total
    }

    /// Whether the only news is that there is more to scroll back to.
    pub fn only_grew(&self, before: &Self) -> bool {
        self.at_the_end()
            && before.at_the_end()
            && *self
                == Self {
                    scroll: self.scroll,
                    ..before.clone()
                }
    }
}

#[derive(Clone, Default, Serialize)]
struct Entry {
    #[serde(flatten)]
    status: Status,
    alert: Option<Alert>,
    bells: u32,
    ended: bool,
    /// Why no shell could start in it.
    error: Option<String>,
    #[serde(skip)]
    seen: bool,
}

#[derive(Default)]
struct Told {
    terminals: BTreeMap<u32, Entry>,
    /// How many things that happen once were told, so that none looks like the one before it.
    count: u64,
}

impl Told {
    fn next(&mut self) -> u64 {
        self.count += 1;
        self.count
    }
}

#[derive(Serialize)]
struct Copied<'a> {
    count: u64,
    text: &'a str,
}

#[derive(Serialize)]
struct Asked {
    count: u64,
    id: u32,
}

#[derive(Serialize)]
struct Ended {
    count: u64,
    id: u32,
    text: String,
    /// How long it took, in seconds.
    took: u64,
    failed: bool,
}

/// Tells the window what goes on in every terminal.
#[derive(Clone)]
pub struct Report {
    out: Sender,
    told: Arc<Mutex<Told>>,
}

impl Report {
    pub fn new(out: Sender) -> Self {
        Self {
            out,
            told: Arc::default(),
        }
    }

    pub fn add(&self, id: u32) {
        let mut told = self.told.lock().unwrap();
        told.terminals.insert(id, Entry::default());
        self.publish(&told);
    }

    pub fn forget(&self, id: u32) {
        let mut told = self.told.lock().unwrap();
        told.terminals.remove(&id);
        self.publish(&told);
    }

    pub fn failed(&self, id: u32, error: String) {
        self.change(id, |entry| entry.error = Some(error));
    }

    pub fn keep(&self, id: u32, status: Status) {
        self.change(id, |entry| entry.status = status);
    }

    pub fn ended(&self, id: u32) {
        self.change(id, |entry| entry.ended = true);
    }

    /// Whether the person has the terminal in front of them.
    pub fn seen(&self, id: u32, seen: bool) {
        self.change(id, |entry| {
            entry.seen = seen;
            if seen {
                entry.alert = None;
            }
        });
    }

    pub fn tell(&self, id: u32, happening: Happening) {
        match happening {
            Happening::Bell => self.change(id, |entry| {
                entry.bells += 1;
                if !entry.seen {
                    entry.alert.get_or_insert(Alert::Done);
                }
            }),
            Happening::Finished(finished) => self.finished(id, finished),
            Happening::Copied(text) => {
                let count = self.told.lock().unwrap().next();
                self.out
                    .send("terminal.copied", &Copied { count, text: &text });
            }
            Happening::Notified { title, body } => self.notified(id, title, body),
        }
    }

    /// Asks the window for the text on the clipboard.
    pub fn ask_clipboard(&self, id: u32) {
        let count = self.told.lock().unwrap().next();
        self.out
            .send("terminal.clipboard-asked", &Asked { count, id });
    }

    fn notified(&self, id: u32, title: String, body: String) {
        let mut seen = true;
        self.change(id, |entry| {
            seen = entry.seen;
            if !seen {
                entry.alert.get_or_insert(Alert::Done);
            }
        });
        if !seen {
            let (title, body) = if title.is_empty() {
                (body, title)
            } else {
                (title, body)
            };
            notice::send(self.out.clone(), Notice { id, title, body });
        }
    }

    fn finished(&self, id: u32, finished: Finished) {
        let mut seen = true;
        self.change(id, |entry| {
            seen = entry.seen;
            if !seen && finished.failed {
                entry.alert = Some(Alert::Failed);
            } else if !seen && finished.took >= NOTABLE {
                entry.alert.get_or_insert(Alert::Done);
            }
        });
        if !seen && finished.took >= LONG {
            self.out.send(
                "terminal.finished",
                &Ended {
                    count: self.told.lock().unwrap().next(),
                    id,
                    text: finished.text,
                    took: finished.took.as_secs(),
                    failed: finished.failed,
                },
            );
        }
    }

    fn change(&self, id: u32, change: impl FnOnce(&mut Entry)) {
        let mut told = self.told.lock().unwrap();
        if let Some(entry) = told.terminals.get_mut(&id) {
            change(entry);
            self.publish(&told);
        }
    }

    fn publish(&self, told: &Told) {
        self.out.send("terminal.sessions", &told.terminals);
    }
}
