use std::os::fd::{AsFd, OwnedFd};
use std::sync::mpsc::Receiver;
use std::time::{Duration, Instant};

use adler::App;
use adler::grid::GridUpdate;
use libghostty_vt::error::Result;
use rustix::event::{PollFd, PollFlags, Timespec, poll};

use super::super::engine::{Engine, Size};
use super::super::shell::pty::Pty;
use super::super::status::{Report, Status};
use super::{Message, Sight};

/// How often output is shown while more of it keeps coming.
const FRAME: Duration = Duration::from_millis(8);
/// How long a program can take over a picture it wants shown all at once.
const PATIENCE: Duration = Duration::from_millis(200);
/// How often to tell that there is more to scroll back to, while more keeps coming.
const GROWTH: Duration = Duration::from_millis(150);
const QUIET: Duration = Duration::from_millis(300);
const EDGE_SCROLL: Duration = Duration::from_millis(40);
const COMPRESSION: Duration = Duration::from_millis(20);
const READ_BYTES: usize = 128 * 1024;

/// A terminal at work, on its own thread.
pub struct Running {
    id: u32,
    pty: Pty,
    pub engine: Engine,
    app: App,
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
    pub fn new(id: u32, pty: Pty, engine: Engine, app: App, report: Report) -> Self {
        let now = Instant::now();
        Self {
            id,
            pty,
            engine,
            app,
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

    pub fn run(&mut self, wake: &OwnedFd, messages: &Receiver<Message>) -> Result<()> {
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
                        Message::Ask(ask) => ask(self)?,
                        Message::Close => return Ok(()),
                    }
                    self.answer();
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
            self.app.grid(update);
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

    pub fn end(self) {
        self.app.grid(GridUpdate {
            grid: self.id,
            rows: 0,
            changed: Vec::new(),
            cursor: None,
            pictures: None,
        });
        self.report.ended(self.id);
        self.pty.collect();
    }

    /// Takes on another size, unless it has it already.
    pub fn fit(&mut self, size: Size) -> Result<()> {
        if self.engine.size() != size {
            self.engine.resize(size)?;
            let _ = self.pty.resize(size);
        }
        Ok(())
    }

    pub fn look(&mut self, sight: Sight) -> Result<()> {
        if sight.visible && !self.visible {
            self.engine.repaint();
        }
        self.visible = sight.visible;
        self.report.seen(self.id, sight.seen);
        self.engine.focus(sight.focused)
    }
}
