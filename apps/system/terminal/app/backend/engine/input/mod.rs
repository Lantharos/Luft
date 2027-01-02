//! What the person types, pastes, points at and selects.

pub mod keys;
pub mod mouse;

use libghostty_vt::effect::ClipboardMime;
use libghostty_vt::error::Result;
use libghostty_vt::focus;
use libghostty_vt::mode::Mode;
use libghostty_vt::paste::Options;
use libghostty_vt::screen::Screen;
use libghostty_vt::terminal::ScrollViewport;

use super::heard::PLAIN_TEXT;
use super::history::text_of;
use super::link::{self, Link};
use super::{Engine, Happening};
use keys::Stroke;
use mouse::{Pointer, PointerAction, PointerButton};

const LONGEST_SEARCH: usize = 200;

impl Engine {
    fn typed(&mut self, bytes: &[u8]) -> Result<()> {
        if bytes.is_empty() {
            return Ok(());
        }
        self.reply(bytes);
        self.land()
    }

    /// Goes to where typed text lands, away from what is selected.
    fn land(&mut self) -> Result<()> {
        self.terminal.set_selection(None)?;
        self.selected = None;
        self.selecting.forget(&self.terminal);
        self.scroll_to(ScrollViewport::Bottom)
    }

    pub fn press(&mut self, stroke: Stroke) -> Result<()> {
        let mut bytes = Vec::new();
        let released = !stroke.pressed;
        self.keys.press(&self.terminal, stroke, &mut bytes)?;
        if released {
            self.reply(&bytes);
            return Ok(());
        }
        self.typed(&bytes)
    }

    pub fn compose(&mut self, text: String) {
        self.painter.compose(text);
    }

    pub fn write(&mut self, text: &str) -> Result<()> {
        self.typed(text.as_bytes())
    }

    pub fn paste(&mut self, text: &str) -> Result<()> {
        let pasted = self.terminal.paste(
            Options::new().with_allow_unsafe(true),
            &[ClipboardMime::new(PLAIN_TEXT)],
            |_, out| out.write_all(text.as_bytes()),
        )?;
        if pasted {
            self.land()?;
        }
        Ok(())
    }

    pub fn focus(&mut self, focused: bool) -> Result<()> {
        if std::mem::replace(&mut self.focused, focused) != focused
            && self.terminal.mode(Mode::FOCUS_EVENT)?
        {
            let event = if focused {
                focus::Event::Gained
            } else {
                focus::Event::Lost
            };
            let mut bytes = [0; 8];
            let length = event.encode(&mut bytes)?;
            self.reply(&bytes[..length]);
        }
        Ok(())
    }

    pub fn takes_mouse(&self) -> Result<bool> {
        self.terminal.is_mouse_tracking()
    }

    pub fn bracketed(&self) -> Result<bool> {
        self.terminal.mode(Mode::BRACKETED_PASTE)
    }

    pub fn point(&mut self, pointer: Pointer) -> Result<()> {
        let size = self.size;
        let takes = self.takes_mouse()? && !pointer.held.shift && !self.selecting.held();
        if takes || self.reports.taking() {
            let mut bytes = Vec::new();
            self.reports
                .pointer(&self.terminal, &size, pointer, &mut bytes)?;
            self.reply(&bytes);
            return Ok(());
        }
        let terminal = &self.terminal;
        match (pointer.action, pointer.button) {
            (PointerAction::Press, Some(PointerButton::Left)) => {
                self.selecting.press(terminal, &size, pointer)?;
                self.selected = None;
            }
            (PointerAction::Release, Some(PointerButton::Left)) | (PointerAction::Cancel, _) => {
                self.selecting.release(terminal, &size)?;
                let text = self.selected_text()?;
                self.selected = text.as_ref().map(|text| {
                    if text.len() <= LONGEST_SEARCH && !text.contains('\n') {
                        text.clone()
                    } else {
                        String::new()
                    }
                });
                if let Some(text) = text.filter(|_| self.look.copies_selection) {
                    self.happened(Happening::Copied(text));
                }
            }
            (PointerAction::Move, _) if self.selecting.held() => {
                self.selecting.drag(terminal, &size, pointer)?;
            }
            (PointerAction::Move, _) => {
                let under = size.under(pointer);
                let link = if pointer.held.ctrl {
                    link::at(terminal, under.x, under.y as u16)?
                } else {
                    None
                };
                self.point_to(link);
            }
            _ => {}
        }
        Ok(())
    }

    pub(super) fn point_to(&mut self, link: Option<Link>) {
        if self.link != link {
            self.link = link;
            self.painter.repaint();
        }
    }

    pub fn link(&self) -> Option<&str> {
        self.link.as_ref().map(|link| link.address.as_str())
    }

    /// Scrolls by a part of a row or many of them, whichever way the program wants that.
    pub fn wheel(&mut self, rows: f32, pointer: Pointer) -> Result<()> {
        if self.wheel * rows < 0.0 {
            self.wheel = 0.0;
        }
        self.wheel += rows;
        let whole = self.wheel.trunc();
        self.wheel -= whole;
        if whole == 0.0 {
            return Ok(());
        }
        let (up, count) = (whole < 0.0, whole.abs() as usize);
        let mut bytes = Vec::new();
        if self.takes_mouse()? && !pointer.held.shift {
            for _ in 0..count {
                self.reports
                    .wheel(&self.terminal, &self.size, up, pointer, &mut bytes)?;
            }
        } else if self.terminal.active_screen()? == Screen::Alternate {
            if self.terminal.mode(Mode::ALT_SCROLL)? {
                for _ in 0..count {
                    self.keys.arrow(&self.terminal, up, &mut bytes)?;
                }
            }
        } else {
            return self.scroll_to(ScrollViewport::Delta(whole as isize));
        }
        self.reply(&bytes);
        Ok(())
    }

    /// Which way selecting past an edge scrolls, if it does.
    pub fn drags_past_edge(&self) -> Result<Option<isize>> {
        self.selecting.scrolls(&self.terminal)
    }

    pub fn drag_past_edge(&mut self, by: isize) -> Result<()> {
        self.selecting.scroll(&mut self.terminal, &self.size, by)?;
        self.changed()
    }

    pub fn select_all(&mut self) -> Result<()> {
        let all = self.terminal.select_all()?;
        self.selected = all.map(|_| String::new());
        self.terminal.set_selection(all)?;
        Ok(())
    }

    /// Copies what is selected.
    pub fn copy(&mut self) -> Result<()> {
        if let Some(text) = self.selected_text()? {
            self.happened(Happening::Copied(text));
        }
        Ok(())
    }

    fn selected_text(&self) -> Result<Option<String>> {
        let Some(selection) = self.terminal.selection()? else {
            return Ok(None);
        };
        let text = text_of(&self.terminal, selection)?;
        Ok(Some(text).filter(|text| !text.is_empty()))
    }
}
