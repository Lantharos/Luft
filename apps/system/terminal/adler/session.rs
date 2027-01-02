//! A terminal on a thread of its own, between the program in it and the window.

use std::io;
use std::os::fd::{AsFd, OwnedFd};
use std::process::Command;
use std::sync::Arc;
use std::sync::mpsc::{self, Receiver, Sender as Queue, SyncSender};
use std::thread;
use std::time::{Duration, Instant};

use libghostty_vt::error::Result;
use libghostty_vt::terminal::ScrollViewport;
use rustix::event::{EventfdFlags, PollFd, PollFlags, Timespec, eventfd, poll};
use serde::Deserialize;

use super::engine::{Engine, Look, Pointer, Size, Stroke};
use super::shell::pty::{Foreground, Pty};
use super::status::{Report, Status};
use crate::Sender;

/// How often output is shown while more of it keeps coming.
const FRAME: Duration = Duration::from_millis(8);
/// How long a program can take over a picture it wants shown all at once.
const PATIENCE: Duration = Duration::from_millis(200);
/// How often to tell that there is more to scroll back to, while more keeps coming.
const GROWTH: Duration = Duration::from_millis(150);
/// How long a program waits for the clipboard, which the window has to get from another one.
const CLIPBOARD: Duration = Duration::from_secs(1);
const QUIET: Duration = Duration::from_millis(300);
const EDGE_SCROLL: Duration = Duration::from_millis(40);
const COMPRESSION: Duration = Duration::from_millis(20);
const READ_BYTES: usize = 128 * 1024;

#[derive(Debug, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Request {
    Fit {
        columns: u16,
        rows: u16,
        cell: [u32; 2],
        scale: f32,
    },
    Look {
        visible: bool,
        focused: bool,
        seen: bool,
    },
    Key(Stroke),
    Type {
        text: String,
    },
    Compose {
        text: String,
    },
    Paste {
        text: String,
    },
    Pointer(Pointer),
    Wheel {
        rows: f32,
        at: Pointer,
    },
    ScrollTo {
        row: Option<u32>,
    },
    Command {
        forwards: bool,
    },
    Find {
        query: String,
        match_case: bool,
        regex: bool,
    },
    FindNext {
        back: bool,
    },
    StopFinding,
    SelectAll,
    Copy,
    Clear,
}

enum Message {
    Request(Request),
    Dress(Arc<Look>),
    Close,
}

pub struct Session {
    queue: Queue<Message>,
    clipboard: SyncSender<String>,
    wake: Arc<OwnedFd>,
    pub foreground: Foreground,
}

impl Session {
    pub fn start(
        id: u32,
        command: Command,
        size: Size,
        look: Arc<Look>,
        out: Sender,
        report: Report,
    ) -> io::Result<Self> {
        let pty = Pty::start(command, size)?;
        let foreground = pty.foreground();
        let wake = Arc::new(eventfd(0, EventfdFlags::CLOEXEC | EventfdFlags::NONBLOCK)?);
        let (queue, messages) = mpsc::channel();
        let (clipboard, given) = mpsc::sync_channel(1);
        let woken = wake.clone();
        thread::Builder::new()
            .name(format!("terminal {id}"))
            .spawn(move || {
                let asked = report.clone();
                let read_clipboard = Box::new(move || {
                    while given.try_recv().is_ok() {}
                    asked.ask_clipboard(id);
                    given.recv_timeout(CLIPBOARD).ok()
                });
                let ran = Engine::new(size, look, read_clipboard).and_then(|engine| {
                    let mut running = Running::new(id, pty, engine, out, report);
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

    pub fn request(&self, request: Request) {
        self.send(Message::Request(request));
    }

    /// Hands over the text on the clipboard, unless nobody waits for it any more.
    pub fn give_clipboard(&self, text: String) {
        let _ = self.clipboard.try_send(text);
    }

    pub fn dress(&self, look: Arc<Look>) {
        self.send(Message::Dress(look));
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

struct Running {
    id: u32,
    pty: Pty,
    engine: Engine,
    out: Sender,
    report: Report,
    visible: bool,
    told: Option<Status>,
    told_at: Instant,
    /// Something is there to show.
    dirty: bool,
    shown: Instant,
    held_since: Option<Instant>,
    /// More was written since the terminal was last looked through or tidied up.
    stale: bool,
    tidied: bool,
    written: Instant,
    scrolled: Instant,
}

impl Running {
    fn new(id: u32, pty: Pty, engine: Engine, out: Sender, report: Report) -> Self {
        let now = Instant::now();
        Self {
            id,
            pty,
            engine,
            out,
            report,
            visible: false,
            told: None,
            told_at: now,
            dirty: true,
            shown: now - FRAME,
            held_since: None,
            stale: false,
            tidied: true,
            written: now,
            scrolled: now,
        }
    }

    fn run(&mut self, wake: &OwnedFd, messages: &Receiver<Message>) -> Result<()> {
        let mut buffer = vec![0; READ_BYTES];
        loop {
            let wait = self.next_due()?.map(|due| {
                let left = due.saturating_duration_since(Instant::now());
                Timespec::try_from(left).expect("a wait is short")
            });
            let mut wanted = PollFlags::IN;
            if self.pty.sending() {
                wanted |= PollFlags::OUT;
            }
            let [pty, woken, exited] = {
                let mut fds = [
                    PollFd::new(&self.pty, wanted),
                    PollFd::from_borrowed_fd(wake.as_fd(), PollFlags::IN),
                    PollFd::from_borrowed_fd(self.pty.exit(), PollFlags::IN),
                ];
                if poll(&mut fds, wait.as_ref()).is_err() {
                    continue;
                }
                fds.map(|fd| fd.revents())
            };
            if !woken.is_empty() {
                let _ = rustix::io::read(wake, &mut [0; 8]);
                while let Ok(message) = messages.try_recv() {
                    match message {
                        Message::Request(request) => self.handle(request)?,
                        Message::Dress(look) => self.engine.dress(look)?,
                        Message::Close => return Ok(()),
                    }
                    self.dirty = true;
                }
            }
            if pty.contains(PollFlags::OUT) {
                self.pty.send();
            }
            let open = pty.difference(PollFlags::OUT).is_empty() || self.read(&mut buffer)?;
            if !exited.is_empty() || !open {
                while self.read(&mut buffer)? && self.written.elapsed() < FRAME {}
                return self.show(Instant::now());
            }
            self.settle()?;
        }
    }

    /// Reads for as long as a frame at most, and says whether there can be more.
    fn read(&mut self, buffer: &mut [u8]) -> Result<bool> {
        let started = Instant::now();
        while started.elapsed() < FRAME {
            match self.pty.read(buffer) {
                Ok(0) => return Ok(true),
                Ok(count) => {
                    self.engine.read(&buffer[..count])?;
                    self.dirty = true;
                    self.stale = true;
                    self.tidied = false;
                    self.written = Instant::now();
                    self.answer();
                }
                Err(_) => return Ok(false),
            }
        }
        Ok(true)
    }

    fn answer(&mut self) {
        let replies = self.engine.take_replies();
        if !replies.is_empty() {
            self.pty.write(&replies);
        }
    }

    /// Does what is due: scrolls while text is selected past an edge, shows what changed and tidies
    /// up once it's quiet.
    fn settle(&mut self) -> Result<()> {
        let now = Instant::now();
        self.answer();
        if let Some(by) = self.engine.drags_past_edge()?
            && now >= self.scrolled + EDGE_SCROLL
        {
            self.engine.drag_past_edge(by)?;
            self.scrolled = now;
            self.dirty = true;
        }
        if self.moving().is_some_and(|due| now >= due) {
            self.dirty = true;
        }
        if self.dirty && self.engine.waits()? {
            self.held_since.get_or_insert(now);
        } else {
            self.held_since = None;
        }
        if self.dirty && self.due() <= now {
            self.show(now)?;
        }
        if !self.dirty && now >= self.written + QUIET {
            if std::mem::take(&mut self.stale) {
                if self.engine.finding() {
                    self.engine.find_again()?;
                }
                self.show(now)?;
            } else if !self.tidied {
                self.tidied = !self.engine.compress()?;
            }
        }
        for happening in self.engine.take_happenings() {
            self.report.tell(self.id, happening);
        }
        Ok(())
    }

    fn due(&self) -> Instant {
        match self.held_since {
            Some(since) => since + PATIENCE,
            None => self.shown + FRAME,
        }
    }

    fn next_due(&self) -> Result<Option<Instant>> {
        let edge = self
            .engine
            .drags_past_edge()?
            .map(|_| self.scrolled + EDGE_SCROLL);
        let quiet = self.written + QUIET;
        let tidying = if self.dirty {
            Some(self.due())
        } else if self.stale {
            Some(quiet)
        } else if !self.tidied {
            Some(quiet.max(Instant::now() + COMPRESSION))
        } else {
            None
        };
        Ok(edge.into_iter().chain(tidying).chain(self.moving()).min())
    }

    /// When a picture that is seen moves next.
    fn moving(&self) -> Option<Instant> {
        self.engine.next_frame().filter(|_| self.visible)
    }

    fn show(&mut self, now: Instant) -> Result<()> {
        self.dirty = false;
        self.shown = now;
        let mut blinks = false;
        if self.visible {
            let (update, blinking) = self.engine.paint(self.id)?;
            self.out.grid(update);
            blinks = blinking;
        }
        let status = Status::of(&self.engine, blinks)?;
        let old = self.told.as_ref();
        let news = old.is_none_or(|old| *old != status);
        let small = old.is_some_and(|old| status.only_grew(old)) && self.stale;
        if news && !(small && now < self.told_at + GROWTH) {
            self.report.keep(self.id, status.clone());
            self.told = Some(status);
            self.told_at = now;
        }
        Ok(())
    }

    fn end(self) {
        self.out.grid(adler::shell::GridUpdate {
            grid: self.id,
            rows: 0,
            changed: Vec::new(),
            cursor: None,
            pictures: None,
        });
        self.report.ended(self.id);
        self.pty.collect();
    }

    fn handle(&mut self, request: Request) -> Result<()> {
        let engine = &mut self.engine;
        match request {
            Request::Fit {
                columns,
                rows,
                cell,
                scale,
            } => {
                let size = Size {
                    columns,
                    rows,
                    cell,
                    scale,
                };
                if engine.size() != size {
                    engine.resize(size)?;
                    let _ = self.pty.resize(size);
                }
            }
            Request::Look {
                visible,
                focused,
                seen,
            } => {
                if visible && !self.visible {
                    engine.repaint();
                }
                self.visible = visible;
                self.report.seen(self.id, seen);
                engine.focus(focused)?;
            }
            Request::Key(stroke) => engine.press(stroke)?,
            Request::Type { text } => engine.write(&text)?,
            Request::Compose { text } => engine.compose(text),
            Request::Paste { text } => engine.paste(&text)?,
            Request::Pointer(pointer) => engine.point(pointer)?,
            Request::Wheel { rows, at } => engine.wheel(rows, at)?,
            Request::ScrollTo { row } => engine.scroll_to(match row {
                Some(row) => ScrollViewport::Row(row as usize),
                None => ScrollViewport::Bottom,
            })?,
            Request::Command { forwards } => engine.scroll_to_command(forwards)?,
            Request::Find {
                query,
                match_case,
                regex,
            } => engine.find(&query, match_case, regex)?,
            Request::FindNext { back } => engine.find_next(back)?,
            Request::StopFinding => engine.stop_finding()?,
            Request::SelectAll => engine.select_all()?,
            Request::Copy => engine.copy()?,
            Request::Clear => engine.clear()?,
        }
        self.answer();
        Ok(())
    }
}
