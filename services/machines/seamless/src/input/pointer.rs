//! The pointer over a guest window: moves, clicks and scrolling go to the
//! guest; presses on its title bar and edges move and resize the window.

use std::time::{Duration, Instant};

use luft_machines::seamless::{Area, Button, Edge, FromHost};
use smithay_client_toolkit::dispatch2::Dispatch2;
use wayland_client::protocol::wl_pointer::{self, Axis, ButtonState, WlPointer};
use wayland_client::{Connection, Proxy, QueueHandle, WEnum};
use wayland_protocols::xdg::shell::client::xdg_toplevel::ResizeEdge;

use super::{Asking, Over, Part};
use crate::state::Seamless;

const BUTTON_LEFT: u32 = 0x110;
const DOUBLE_CLICK: Duration = Duration::from_millis(400);
/// How far into a window's corner a margin resizes both ways.
const CORNER: f64 = 16.0;
/// Wheel units, 120 to a notch, per logical pixel of smooth scrolling.
const SMOOTH: f64 = 8.0;

pub struct PointerData;

fn button(code: u32) -> Option<Button> {
    match code {
        0x110 => Some(Button::Left),
        0x111 => Some(Button::Right),
        0x112 => Some(Button::Middle),
        0x113 => Some(Button::Back),
        0x114 => Some(Button::Forward),
        _ => None,
    }
}

fn resize_edge(edge: Edge) -> ResizeEdge {
    match edge {
        Edge::Top => ResizeEdge::Top,
        Edge::Bottom => ResizeEdge::Bottom,
        Edge::Left => ResizeEdge::Left,
        Edge::Right => ResizeEdge::Right,
        Edge::TopLeft => ResizeEdge::TopLeft,
        Edge::TopRight => ResizeEdge::TopRight,
        Edge::BottomLeft => ResizeEdge::BottomLeft,
        Edge::BottomRight => ResizeEdge::BottomRight,
    }
}

impl Seamless {
    /// Which edge of its window a point of the margin is at.
    pub fn margin_edge(&self, id: u64, (x, y): (f64, f64)) -> Option<Edge> {
        let shown = self.shown.get(&id)?;
        let margin = f64::from(shown.toplevel()?.margin);
        let width = f64::from(self.to_logical(shown.size.0));
        let height = f64::from(self.to_logical(shown.size.1));
        let left = x < margin + CORNER;
        let right = x >= margin + width - CORNER;
        let top = y < margin + CORNER;
        let bottom = y >= margin + height - CORNER;
        match (top, bottom, left, right) {
            (true, _, true, _) => Some(Edge::TopLeft),
            (true, _, _, true) => Some(Edge::TopRight),
            (_, true, true, _) => Some(Edge::BottomLeft),
            (_, true, _, true) => Some(Edge::BottomRight),
            (true, ..) => Some(Edge::Top),
            (_, true, ..) => Some(Edge::Bottom),
            (_, _, true, _) => Some(Edge::Left),
            (_, _, _, true) => Some(Edge::Right),
            _ => None,
        }
    }

    fn moved(&mut self) {
        let Some(over) = self.input.over else {
            return;
        };
        match over.part {
            Part::Content if self.input.asking.is_none() => {
                let (x, y) = self.input.at;
                self.say(&FromHost::Pointer {
                    id: over.id,
                    x: self.to_guest(x),
                    y: self.to_guest(y),
                });
            }
            Part::Content => {}
            Part::Margin => self.show_cursor(),
        }
    }

    fn pressed(&mut self, serial: u32, code: u32, state: ButtonState) {
        let Some(over) = self.input.over else {
            return;
        };
        let pressed = state == ButtonState::Pressed;
        if pressed {
            self.input.serial = serial;
            self.input.pressed = Some((serial, Instant::now()));
        }
        if over.part == Part::Margin {
            if pressed && code == BUTTON_LEFT {
                let edge = self.margin_edge(over.id, self.input.at);
                self.resize(over.id, serial, edge);
            }
            return;
        }
        let Some(button) = button(code) else {
            return;
        };
        if let Some(asking) = self.input.asking.as_mut() {
            asking.released |= !pressed && button == Button::Left;
            return;
        }
        let is_toplevel = self
            .shown
            .get(&over.id)
            .is_some_and(|shown| shown.toplevel().is_some());
        if pressed && button == Button::Left && is_toplevel {
            let question = self.input.question();
            self.input.asking = Some(Asking {
                id: over.id,
                serial,
                question,
                released: false,
            });
            let (x, y) = self.input.at;
            return self.say(&FromHost::Point {
                id: over.id,
                x: self.to_guest(x),
                y: self.to_guest(y),
                serial: question,
            });
        }
        self.say(&FromHost::Button { button, pressed });
    }

    /// The guest said what lies under a press it was asked about.
    pub fn answered(&mut self, id: u64, question: u32, area: Area) {
        let Some(asking) = self
            .input
            .asking
            .take_if(|asking| asking.question == question && asking.id == id)
        else {
            return;
        };
        let double = self
            .input
            .caption_clicked
            .take()
            .is_some_and(|(clicked, at)| clicked == id && at.elapsed() < DOUBLE_CLICK);
        let Some(toplevel) = self.shown.get(&id).and_then(|shown| shown.toplevel()) else {
            return;
        };
        let seat = self.input.seat.clone();
        match area {
            Area::Content => {
                self.moved_to_press();
                self.say(&FromHost::Button {
                    button: Button::Left,
                    pressed: true,
                });
                if asking.released {
                    self.say(&FromHost::Button {
                        button: Button::Left,
                        pressed: false,
                    });
                }
            }
            Area::TitleBar if double => toplevel.toggle_maximized(),
            Area::TitleBar => {
                self.input.caption_clicked = Some((id, Instant::now()));
                if let (Some(seat), false) = (seat, asking.released) {
                    toplevel.window.move_(&seat, asking.serial);
                }
            }
            Area::Edge { edge } => self.resize(id, asking.serial, Some(edge)),
            Area::Minimize => toplevel.window.set_minimized(),
            Area::Maximize => toplevel.toggle_maximized(),
            Area::Close => self.say(&FromHost::Close { id }),
        }
    }

    /// Catches the guest's pointer up with moves made while it was asked.
    fn moved_to_press(&mut self) {
        let asking = self.input.asking.take();
        self.moved();
        self.input.asking = asking;
    }

    fn resize(&self, id: u64, serial: u32, edge: Option<Edge>) {
        let (Some(edge), Some(seat)) = (edge, self.input.seat.as_ref()) else {
            return;
        };
        if let Some(toplevel) = self.shown.get(&id).and_then(|shown| shown.toplevel()) {
            toplevel.window.resize(seat, serial, resize_edge(edge));
        }
    }

    fn scroll_frame(&mut self) {
        let scrolled = std::mem::take(&mut self.input.scrolled);
        let (vertical, horizontal) = if scrolled.notches != (0, 0) {
            scrolled.notches
        } else {
            (
                (scrolled.smooth.0 * SMOOTH).round() as i32,
                (scrolled.smooth.1 * SMOOTH).round() as i32,
            )
        };
        if (vertical, horizontal) != (0, 0)
            && self
                .input
                .over
                .is_some_and(|over| over.part == Part::Content)
        {
            self.say(&FromHost::Scroll {
                vertical: -vertical,
                horizontal,
            });
        }
    }
}

impl Dispatch2<WlPointer, Seamless> for PointerData {
    fn event(
        &self,
        state: &mut Seamless,
        _: &WlPointer,
        event: wl_pointer::Event,
        _: &Connection,
        _: &QueueHandle<Seamless>,
    ) {
        match event {
            wl_pointer::Event::Enter {
                serial,
                surface,
                surface_x,
                surface_y,
            } => {
                let Some(id) = state.window_of(&surface.id()) else {
                    return;
                };
                let part = if state.shown[&id].content == surface {
                    Part::Content
                } else {
                    Part::Margin
                };
                state.input.over = Some(Over { id, part, serial });
                state.input.at = (surface_x, surface_y);
                state.show_cursor();
                state.moved();
            }
            wl_pointer::Event::Leave { .. } => state.input.over = None,
            wl_pointer::Event::Motion {
                surface_x,
                surface_y,
                ..
            } => {
                state.input.at = (surface_x, surface_y);
                state.moved();
            }
            wl_pointer::Event::Button {
                serial,
                button,
                state: WEnum::Value(pressed),
                ..
            } => state.pressed(serial, button, pressed),
            wl_pointer::Event::AxisValue120 {
                axis: WEnum::Value(axis),
                value120,
            } => match axis {
                Axis::VerticalScroll => state.input.scrolled.notches.0 += value120,
                Axis::HorizontalScroll => state.input.scrolled.notches.1 += value120,
                _ => {}
            },
            wl_pointer::Event::Axis {
                axis: WEnum::Value(axis),
                value,
                ..
            } => match axis {
                Axis::VerticalScroll => state.input.scrolled.smooth.0 += value,
                Axis::HorizontalScroll => state.input.scrolled.smooth.1 += value,
                _ => {}
            },
            wl_pointer::Event::Frame => state.scroll_frame(),
            _ => {}
        }
    }
}
