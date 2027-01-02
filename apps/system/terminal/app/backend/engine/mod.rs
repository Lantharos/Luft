//! One terminal: Ghostty's, with what Luft adds around it.

pub mod colors;
mod find;
mod heard;
mod history;
mod input;
mod link;
mod paint;
pub mod pictures;

#[cfg(test)]
mod tests;

use std::sync::Arc;
use std::time::Instant;

use adler::grid::GridUpdate;
use libghostty_vt::color::Palette;
use libghostty_vt::error::Result;
use libghostty_vt::mode::Mode;
use libghostty_vt::screen::Screen;
use libghostty_vt::terminal::{
    Boundary, CompressionMode, CompressionResult, CursorStyle, ScrollViewport,
};

use colors::{Colors, color, index};
use find::Find;
pub use heard::Progress;
use heard::{Heard, Mark, scheme, words};
use history::History;
pub use history::{Finished, Pinned};
use input::keys::Keys;
pub use input::keys::Stroke;
pub use input::mouse::Pointer;
use input::mouse::{Reports, Selecting};
use link::Link;
use paint::Painter;

/// Asks the window for the text on the clipboard, and waits for it a little.
pub type Clipboard = Box<dyn FnMut() -> Option<String>>;

pub type Terminal = libghostty_vt::Terminal<'static>;

#[adler::data]
#[derive(Clone, Copy, PartialEq)]
pub struct Size {
    pub columns: u16,
    pub rows: u16,
    /// The size of a cell in pixels of the screen.
    pub cell: [u32; 2],
    pub scale: f32,
}

/// What the person set for every terminal.
#[derive(Clone, Debug, PartialEq)]
pub struct Look {
    pub colors: Colors,
    pub cursor: CursorStyle,
    pub blinks: bool,
    pub history: usize,
    pub copies_selection: bool,
    pub clipboard_reads: bool,
}

/// What happened in a terminal that others have to know about.
pub enum Happening {
    Bell,
    Finished(Finished),
    Copied(String),
    Notified { title: String, body: String },
}

pub struct Engine {
    terminal: Terminal,
    look: Arc<Look>,
    size: Size,
    history: History,
    painter: Painter,
    keys: Keys,
    reports: Reports,
    selecting: Selecting,
    find: Option<Find>,
    link: Option<Link>,
    /// The selected text, which is left empty when it's too much for a search.
    selected: Option<String>,
    /// What the window was called when the command that runs began.
    title_before: String,
    focused: bool,
    wheel: f32,
}

impl Engine {
    pub fn new(size: Size, look: Arc<Look>, clipboard: Clipboard) -> Result<Self> {
        let mut terminal = Terminal::new(size.columns, size.rows)?;
        terminal
            .set_scrollback_max_bytes(usize::MAX)?
            .set_default_mode(Mode::GRAPHEME_CLUSTER, true)?;
        pictures::allow(&mut terminal)?;
        let heard = Heard {
            replies: Vec::new(),
            happenings: Vec::new(),
            marks: Vec::new(),
            progress: Progress::None,
            size,
            dark: look.colors.dark,
            clipboard,
            clipboard_reads: look.clipboard_reads,
        };
        heard.listen(&mut terminal)?;
        let mut engine = Self {
            terminal,
            look: look.clone(),
            size,
            history: History::default(),
            painter: Painter::new()?,
            keys: Keys::new()?,
            reports: Reports::new()?,
            selecting: Selecting::new()?,
            find: None,
            link: None,
            selected: None,
            title_before: String::new(),
            focused: false,
            wheel: 0.0,
        };
        engine.dress(look)?;
        engine.resize(size)?;
        Ok(engine)
    }

    /// Takes over new colours and settings.
    pub fn dress(&mut self, look: Arc<Look>) -> Result<()> {
        let colors = &look.colors;
        let mut palette = Palette::default();
        for (at, &shade) in colors.ansi.iter().enumerate() {
            palette.set(index(at), color(shade));
        }
        self.terminal
            .set_default_color_palette(palette)?
            .set_default_fg_color(color(colors.foreground))?
            .set_default_bg_color(color(colors.background))?
            .set_default_cursor_color(color(colors.cursor))?
            .set_default_cursor_style(look.cursor)?
            .enable_default_cursor_blink(look.blinks)?
            .set_scrollback_max_lines(look.history)?;
        let heard = self.heard();
        heard.clipboard_reads = look.clipboard_reads;
        if std::mem::replace(&mut heard.dark, colors.dark) != colors.dark
            && self.terminal.mode(Mode::COLOR_SCHEME_REPORT)?
        {
            let mut report = [0; 16];
            let length = scheme(colors.dark).encode(&mut report)?;
            self.reply(&report[..length]);
        }
        self.look = look;
        self.painter.repaint();
        Ok(())
    }

    pub fn resize(&mut self, size: Size) -> Result<()> {
        self.size = size;
        self.heard().size = size;
        let [width, height] = size.cell;
        self.terminal
            .resize(size.columns, size.rows, width, height)?;
        self.painter.repaint();
        self.changed()
    }

    /// Takes what the program wrote. It stops wherever the shell could say something, because what
    /// it says is about where the cursor is right then.
    pub fn read(&mut self, mut bytes: &[u8]) -> Result<()> {
        while !bytes.is_empty() {
            let stop = self.terminal.vt_write_until(bytes, Boundary::OSC_END)?;
            bytes = stop.map_or(&[], |stop| &bytes[stop.consumed..]);
            for mark in std::mem::take(&mut self.heard().marks) {
                self.mark(mark)?;
            }
        }
        Ok(())
    }

    fn mark(&mut self, mark: Mark) -> Result<()> {
        match mark {
            Mark::Prompt => self.history.prompted(&self.terminal)?,
            Mark::Input => self.history.ready(&self.terminal)?,
            Mark::Started(command) => {
                self.history.started(&self.terminal, command)?;
                self.title_before = words(self.terminal.title()?);
            }
            Mark::Finished(code) => {
                self.heard().progress = Progress::None;
                if let Some(finished) = self.history.finished(code) {
                    self.happened(Happening::Finished(finished));
                }
            }
        }
        Ok(())
    }

    fn heard(&mut self) -> &mut Heard {
        self.terminal
            .effect_handler_mut()
            .expect("it listens from the start")
    }

    fn happened(&mut self, happening: Happening) {
        self.heard().happenings.push(happening);
    }

    fn reply(&mut self, bytes: &[u8]) {
        self.heard().replies.extend_from_slice(bytes);
    }

    /// What goes to the program since the last call.
    pub fn take_replies(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.heard().replies)
    }

    pub fn take_happenings(&mut self) -> Vec<Happening> {
        std::mem::take(&mut self.heard().happenings)
    }

    pub fn progress(&self) -> Result<Progress> {
        Ok(self.terminal.effect_handler::<Heard>()?.progress)
    }

    pub fn scroll_to(&mut self, place: ScrollViewport) -> Result<()> {
        self.terminal.scroll_viewport(place)?;
        self.point_to(None);
        self.changed()
    }

    pub fn scroll_to_command(&mut self, forwards: bool) -> Result<()> {
        let top = self.scroll()?.0;
        match self.history.next_to(top, forwards) {
            Some(row) => self.scroll_to(ScrollViewport::Row(row as usize)),
            None if forwards => self.scroll_to(ScrollViewport::Bottom),
            None => Ok(()),
        }
    }

    /// The row on top, how many are in sight, and how many there are.
    pub fn scroll(&self) -> Result<(u32, u32, u32)> {
        let bar = self.terminal.scrollbar()?;
        Ok((bar.offset as u32, bar.len as u32, bar.total as u32))
    }

    pub fn clear(&mut self) -> Result<()> {
        if self.terminal.active_screen()? == Screen::Primary
            && let Some(rows) = self
                .history
                .prompt(&self.terminal)?
                .filter(|&rows| rows > 0)
        {
            let (row, column) = (self.terminal.cursor_y()?, self.terminal.cursor_x()?);
            let up = u32::from(row) + 1 - rows;
            let lift = format!("\x1b[H\x1b[{rows}M\x1b[{up};{}H", column + 1);
            self.terminal.vt_write(lift.as_bytes());
        }
        self.terminal.vt_write(pictures::FORGET);
        self.terminal.vt_write(b"\x1b[3J");
        self.history.forget_past();
        self.changed()
    }

    /// Whether the program wants what it writes shown all at once, and isn't done yet.
    pub fn waits(&self) -> Result<bool> {
        self.terminal.mode(Mode::SYNC_OUTPUT)
    }

    pub fn repaint(&mut self) {
        self.painter.repaint();
    }

    pub fn paint(&mut self, grid: u32) -> Result<(GridUpdate, bool)> {
        self.overlay()?;
        let Self { terminal, look, .. } = self;
        self.painter
            .paint(terminal, &look.colors, self.size.cell, grid)
    }

    /// When a picture that moves has something new to show.
    pub fn next_frame(&self) -> Option<Instant> {
        self.painter.pictures.next_frame()
    }

    pub fn size(&self) -> Size {
        self.size
    }

    /// What runs, in its own words if it has any. Nothing while the shell waits for a command.
    pub fn title(&self) -> Result<String> {
        let title = words(self.terminal.title()?);
        if !self.history.told() {
            return Ok(title);
        }
        Ok(match self.history.running() {
            Some(_) if title != self.title_before && !title.is_empty() => title,
            Some(command) => command.lines().next().unwrap_or_default().to_owned(),
            None => String::new(),
        })
    }

    /// The folder the shell is in, if it said so.
    pub fn directory(&self) -> Result<Option<String>> {
        let place = words(self.terminal.pwd()?);
        let Some(rest) = place.strip_prefix("file://") else {
            return Ok(None);
        };
        let path = &rest[rest.find('/').unwrap_or(rest.len())..];
        let path = percent_encoding::percent_decode_str(path).decode_utf8_lossy();
        Ok(Some(path.into_owned()).filter(|path| !path.is_empty()))
    }

    pub fn running(&self) -> bool {
        self.history.running().is_some()
    }

    pub fn selected(&self) -> Option<&str> {
        self.selected.as_deref()
    }

    pub fn failed_commands(&self) -> Result<Vec<u32>> {
        if self.terminal.active_screen()? == Screen::Alternate {
            return Ok(Vec::new());
        }
        let (top, shown, _) = self.scroll()?;
        Ok(self.history.failed_in(top, shown))
    }

    pub fn pinned(&self) -> Result<Option<Pinned>> {
        if self.terminal.active_screen()? == Screen::Alternate {
            return Ok(None);
        }
        let (top, shown, total) = self.scroll()?;
        let pinned = self.history.pinned(top);
        Ok(pinned.filter(|command| command.took.is_none() || top + shown < total))
    }

    /// Makes old output take less memory, a bit at a time. Says whether there is more to do.
    pub fn compress(&mut self) -> Result<bool> {
        Ok(self.terminal.compress(CompressionMode::Incremental)? == CompressionResult::Pending)
    }
}
