use std::time::{Duration, Instant};

use libghostty_vt::error::Result;
use libghostty_vt::mouse::{Action, Button, Encoder, EncoderSize, Event, Position};
use libghostty_vt::point::{Coordinate, Point};
use libghostty_vt::selection::gesture::{
    Autoscroll, AutoscrollTickEvent, DragEvent, Geometry, Gesture, PressEvent, ReleaseEvent,
};
use libghostty_vt::terminal::ScrollViewport;
use serde::Deserialize;

use super::super::{Size, Terminal};
use super::keys::Held;

const REPEATED_CLICK: Duration = Duration::from_millis(500);

#[derive(Clone, Copy, Deserialize, PartialEq, adler::Type)]
#[serde(rename_all = "camelCase")]
pub enum PointerAction {
    Move,
    Press,
    Release,
    Cancel,
}

#[derive(Clone, Copy, Deserialize, PartialEq, adler::Type)]
#[serde(rename_all = "camelCase")]
pub enum PointerButton {
    Left,
    Middle,
    Right,
}

#[derive(Clone, Copy, Deserialize, adler::Type)]
pub struct Pointer {
    pub action: PointerAction,
    pub button: Option<PointerButton>,
    pub x: f32,
    pub y: f32,
    #[serde(flatten)]
    pub held: Held,
}

/// Tells programs about the mouse, for those that asked.
pub struct Reports {
    encoder: Encoder<'static>,
    event: Event<'static>,
    down: Vec<PointerButton>,
}

impl Reports {
    pub fn new() -> Result<Self> {
        let mut encoder = Encoder::new()?;
        encoder.set_track_last_cell(true);
        Ok(Self {
            encoder,
            event: Event::new()?,
            down: Vec::new(),
        })
    }

    pub fn taking(&self) -> bool {
        !self.down.is_empty()
    }

    pub fn pointer(
        &mut self,
        terminal: &Terminal,
        size: &Size,
        pointer: Pointer,
        out: &mut Vec<u8>,
    ) -> Result<()> {
        let action = match (pointer.action, pointer.button) {
            (PointerAction::Press, Some(button)) => {
                self.down.push(button);
                Action::Press
            }
            (PointerAction::Release, Some(button)) => {
                self.down.retain(|&down| down != button);
                Action::Release
            }
            (PointerAction::Move, _) => Action::Motion,
            _ => {
                self.down.clear();
                return Ok(());
            }
        };
        let button = pointer.button.or(self.down.last().copied());
        self.event
            .set_action(action)
            .set_button(button.map(|button| match button {
                PointerButton::Left => Button::Left,
                PointerButton::Middle => Button::Middle,
                PointerButton::Right => Button::Right,
            }));
        self.send(terminal, size, pointer, out)
    }

    pub fn wheel(
        &mut self,
        terminal: &Terminal,
        size: &Size,
        up: bool,
        pointer: Pointer,
        out: &mut Vec<u8>,
    ) -> Result<()> {
        self.event.set_action(Action::Press).set_button(Some(if up {
            Button::Four
        } else {
            Button::Five
        }));
        self.send(terminal, size, pointer, out)
    }

    fn send(
        &mut self,
        terminal: &Terminal,
        size: &Size,
        pointer: Pointer,
        out: &mut Vec<u8>,
    ) -> Result<()> {
        let [cell_width, cell_height] = size.cell;
        self.event
            .set_mods(pointer.held.mods())
            .set_position(Position {
                x: pointer.x * size.scale,
                y: pointer.y * size.scale,
            });
        self.encoder
            .set_options_from_terminal(terminal)
            .set_any_button_pressed(!self.down.is_empty())
            .set_size(EncoderSize {
                screen_width: u32::from(size.columns) * cell_width,
                screen_height: u32::from(size.rows) * cell_height,
                cell_width,
                cell_height,
                padding_top: 0,
                padding_bottom: 0,
                padding_right: 0,
                padding_left: 0,
            })?
            .encode_to_vec(&self.event, out)
    }
}

/// Selects text with the mouse.
pub struct Selecting {
    gesture: Gesture<'static>,
    press: PressEvent<'static>,
    drag: DragEvent<'static>,
    tick: AutoscrollTickEvent<'static>,
    release: ReleaseEvent<'static>,
    started: Instant,
    at: Option<Pointer>,
}

impl Selecting {
    pub fn new() -> Result<Self> {
        let mut press = PressEvent::new()?;
        press.set_repeat_interval(REPEATED_CLICK)?;
        Ok(Self {
            gesture: Gesture::new()?,
            press,
            drag: DragEvent::new()?,
            tick: AutoscrollTickEvent::new()?,
            release: ReleaseEvent::new()?,
            started: Instant::now(),
            at: None,
        })
    }

    pub fn forget(&mut self, terminal: &Terminal) {
        self.gesture.reset(terminal);
        self.at = None;
    }

    pub fn press(&mut self, terminal: &Terminal, size: &Size, pointer: Pointer) -> Result<()> {
        self.at = Some(pointer);
        if pointer.held.shift && self.gesture.query(terminal).anchor()?.is_some() {
            return self.drag(terminal, size, pointer);
        }
        let (x, y) = size.pixel(pointer);
        self.press
            .set_position(x, y)?
            .set_time(self.started.elapsed())?
            .set_repeat_distance(f64::from(size.cell[0]))?;
        let cell = terminal.grid_ref(Point::Viewport(size.under(pointer)))?;
        let selection = self.press.apply(&mut self.gesture, terminal, cell)?;
        terminal.set_selection(selection).map(drop)
    }

    /// Whether a press on the terminal is still held.
    pub fn held(&self) -> bool {
        self.at.is_some()
    }

    pub fn drag(&mut self, terminal: &Terminal, size: &Size, pointer: Pointer) -> Result<()> {
        self.at = Some(pointer);
        let (x, y) = size.pixel(pointer);
        self.drag
            .set_position(x, y)?
            .set_rectangle(pointer.held.ctrl || pointer.held.alt)?;
        let cell = terminal.grid_ref(Point::Viewport(size.under(pointer)))?;
        let selection = self
            .drag
            .apply(&mut self.gesture, terminal, cell, geometry(size))?;
        terminal.set_selection(selection).map(drop)
    }

    pub fn release(&mut self, terminal: &Terminal, size: &Size) -> Result<()> {
        if let Some(pointer) = self.at.take() {
            let cell = terminal.grid_ref(Point::Viewport(size.under(pointer)))?;
            self.release
                .apply(&mut self.gesture, terminal, Some(cell))?;
        }
        Ok(())
    }

    /// Whether the pointer is held above or below the terminal, which scrolls it.
    pub fn scrolls(&self, terminal: &Terminal) -> Result<Option<isize>> {
        if self.at.is_none() {
            return Ok(None);
        }
        Ok(match self.gesture.query(terminal).autoscroll()? {
            Autoscroll::Up => Some(-1),
            Autoscroll::Down => Some(1),
            _ => None,
        })
    }

    pub fn scroll(&mut self, terminal: &mut Terminal, size: &Size, by: isize) -> Result<()> {
        let Some(pointer) = self.at else {
            return Ok(());
        };
        terminal.scroll_viewport(ScrollViewport::Delta(by))?;
        let (x, y) = size.pixel(pointer);
        self.tick
            .set_position(x, y)?
            .set_rectangle(pointer.held.ctrl || pointer.held.alt)?;
        let under = size.under(pointer);
        let selection = self
            .tick
            .apply(&mut self.gesture, terminal, under, geometry(size))?;
        terminal.set_selection(selection).map(drop)
    }
}

fn geometry(size: &Size) -> Geometry {
    Geometry {
        columns: size.columns.into(),
        cell_width: size.cell[0],
        padding_left: 0,
        screen_height: u32::from(size.rows) * size.cell[1],
    }
}

impl Size {
    fn pixel(&self, pointer: Pointer) -> (f64, f64) {
        (
            f64::from(pointer.x * self.scale),
            f64::from(pointer.y * self.scale),
        )
    }

    pub fn under(&self, pointer: Pointer) -> Coordinate {
        let cell = |at: f32, side: u32, count: u16| {
            ((at * self.scale / side as f32).max(0.0) as u32).min(u32::from(count) - 1)
        };
        Coordinate {
            x: cell(pointer.x, self.cell[0], self.columns) as u16,
            y: cell(pointer.y, self.cell[1], self.rows),
        }
    }
}
