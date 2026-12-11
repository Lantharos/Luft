//! The keyboard and pointer, from the surface to the machine: keys as QEMU
//! key numbers, the pointer where the machine's screen is under it, or as
//! movement while it is locked. Ctrl+Alt on its own gives them back.

use std::collections::HashSet;

use sabine::ScrollDelta;

use super::keymap;
use super::qemu::{KeyboardProxy, MouseProxy};

const LEFT_CTRL: u32 = 29;
const RIGHT_CTRL: u32 = 97;
const LEFT_ALT: u32 = 56;
const RIGHT_ALT: u32 = 100;
const WHEEL_UP: u32 = 3;
const WHEEL_DOWN: u32 = 4;
const WHEEL_LEFT: u32 = 7;
const WHEEL_RIGHT: u32 = 8;
const PIXELS_PER_NOTCH: f64 = 48.0;

fn is_ctrl(code: u32) -> bool {
    matches!(code, LEFT_CTRL | RIGHT_CTRL)
}

fn is_alt(code: u32) -> bool {
    matches!(code, LEFT_ALT | RIGHT_ALT)
}

fn button(evdev: u32) -> Option<u32> {
    match evdev {
        0x110 => Some(0),
        0x112 => Some(1),
        0x111 => Some(2),
        0x113 => Some(5),
        0x114 => Some(6),
        _ => None,
    }
}

#[derive(Clone, Copy, Default)]
pub struct Size {
    pub width: u32,
    pub height: u32,
}

pub struct Input {
    keyboard: KeyboardProxy<'static>,
    mouse: MouseProxy<'static>,
    held: HashSet<u32>,
    chord: bool,
    pub absolute: bool,
    pub guest: Size,
    pub surface: Size,
    moved: (f64, f64),
    scrolled: (f64, f64),
}

impl Input {
    pub fn new(
        keyboard: KeyboardProxy<'static>,
        mouse: MouseProxy<'static>,
        absolute: bool,
    ) -> Self {
        Self {
            keyboard,
            mouse,
            held: HashSet::new(),
            chord: false,
            absolute,
            guest: Size::default(),
            surface: Size::default(),
            moved: (0.0, 0.0),
            scrolled: (0.0, 0.0),
        }
    }

    /// Sends a key and says whether it finished Ctrl+Alt pressed on its own,
    /// which gives the keyboard and pointer back to the desktop.
    pub async fn key(&mut self, code: u32, pressed: bool) -> zbus::Result<bool> {
        let released = self.follow_chord(code, pressed);
        if pressed {
            self.held.insert(code);
        } else {
            self.held.remove(&code);
        }
        if let Some(qnum) = keymap::qnum(code) {
            if pressed {
                self.keyboard.press(qnum).await?;
            } else {
                self.keyboard.release(qnum).await?;
            }
        }
        Ok(released)
    }

    fn follow_chord(&mut self, code: u32, pressed: bool) -> bool {
        let modifier = is_ctrl(code) || is_alt(code);
        if !pressed {
            return modifier && std::mem::take(&mut self.chord);
        }
        let held: Vec<u32> = self.held.iter().copied().chain([code]).collect();
        self.chord = held.iter().all(|&key| is_ctrl(key) || is_alt(key))
            && held.iter().copied().any(is_ctrl)
            && held.iter().copied().any(is_alt);
        false
    }

    /// Lets go of every key the machine still thinks is down.
    pub async fn release_all(&mut self) -> zbus::Result<()> {
        self.chord = false;
        for code in std::mem::take(&mut self.held) {
            if let Some(qnum) = keymap::qnum(code) {
                self.keyboard.release(qnum).await?;
            }
        }
        Ok(())
    }

    pub async fn moved_to(&mut self, x: f64, y: f64) -> zbus::Result<()> {
        if !self.absolute || self.surface.width == 0 || self.surface.height == 0 {
            return Ok(());
        }
        let scale = |at: f64, from: u32, to: u32| {
            ((at * f64::from(to) / f64::from(from)).floor() as i64)
                .clamp(0, i64::from(to.max(1)) - 1) as u32
        };
        self.mouse
            .set_abs_position(
                scale(x, self.surface.width, self.guest.width),
                scale(y, self.surface.height, self.guest.height),
            )
            .await
    }

    pub async fn moved_by(&mut self, dx: f64, dy: f64) -> zbus::Result<()> {
        self.moved.0 += dx;
        self.moved.1 += dy;
        let (x, y) = (self.moved.0.trunc(), self.moved.1.trunc());
        if x == 0.0 && y == 0.0 {
            return Ok(());
        }
        self.moved.0 -= x;
        self.moved.1 -= y;
        self.mouse.rel_motion(x as i32, y as i32).await
    }

    pub async fn button(&mut self, code: u32, pressed: bool) -> zbus::Result<()> {
        let Some(button) = button(code) else {
            return Ok(());
        };
        if pressed {
            self.mouse.press(button).await
        } else {
            self.mouse.release(button).await
        }
    }

    pub async fn scroll(&mut self, delta: ScrollDelta) -> zbus::Result<()> {
        let (x, y) = match delta {
            ScrollDelta::Lines { x, y } => (x, y),
            ScrollDelta::Pixels { x, y } => (x / PIXELS_PER_NOTCH, y / PIXELS_PER_NOTCH),
        };
        self.scrolled.0 += x;
        self.scrolled.1 += y;
        let notches = |total: &mut f64| {
            let whole = total.trunc();
            *total -= whole;
            whole as i32
        };
        let (across, down) = (notches(&mut self.scrolled.0), notches(&mut self.scrolled.1));
        let vertical = if down > 0 { WHEEL_UP } else { WHEEL_DOWN };
        let horizontal = if across > 0 { WHEEL_LEFT } else { WHEEL_RIGHT };
        for (wheel, count) in [(vertical, down.abs()), (horizontal, across.abs())] {
            for _ in 0..count {
                self.mouse.press(wheel).await?;
                self.mouse.release(wheel).await?;
            }
        }
        Ok(())
    }
}
