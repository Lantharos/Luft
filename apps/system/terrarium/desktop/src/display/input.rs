//! The keyboard and pointer, from the window to the machine: keys as QEMU key numbers, and the
//! pointer as where it is on the machine's screen or as how it moves. Ctrl+Alt on its own gives
//! them back.

use std::collections::HashSet;

use super::keymap;
use super::qemu::{Display, KeyboardProxy, MouseProxy};

const LEFT_CTRL: u32 = 29;
const RIGHT_CTRL: u32 = 97;
const LEFT_ALT: u32 = 56;
const RIGHT_ALT: u32 = 100;
const WHEEL_UP: u32 = 3;
const WHEEL_DOWN: u32 = 4;
const WHEEL_LEFT: u32 = 7;
const WHEEL_RIGHT: u32 = 8;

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

pub struct Input {
    keyboard: KeyboardProxy<'static>,
    mouse: MouseProxy<'static>,
    keys: HashSet<u32>,
    buttons: HashSet<u32>,
    chord: bool,
    moved: [f32; 2],
    scrolled: [f32; 2],
}

impl Input {
    pub fn new(display: &Display) -> Self {
        Self {
            keyboard: display.keyboard.clone(),
            mouse: display.mouse.clone(),
            keys: HashSet::new(),
            buttons: HashSet::new(),
            chord: false,
            moved: [0.0; 2],
            scrolled: [0.0; 2],
        }
    }

    /// Sends a key and says whether it finished Ctrl+Alt pressed on its own,
    /// which gives the keyboard and pointer back to the desktop.
    pub async fn key(&mut self, code: u32, pressed: bool) -> zbus::Result<bool> {
        let released = self.follow_chord(code, pressed);
        if pressed {
            self.keys.insert(code);
        } else {
            self.keys.remove(&code);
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
        let held: Vec<u32> = self.keys.iter().copied().chain([code]).collect();
        self.chord = held.iter().all(|&key| is_ctrl(key) || is_alt(key))
            && held.iter().copied().any(is_ctrl)
            && held.iter().copied().any(is_alt);
        false
    }

    /// Lets go of every key and button the machine still thinks is down.
    pub async fn release_all(&mut self) -> zbus::Result<()> {
        self.chord = false;
        for code in std::mem::take(&mut self.keys) {
            if let Some(qnum) = keymap::qnum(code) {
                self.keyboard.release(qnum).await?;
            }
        }
        for button in std::mem::take(&mut self.buttons) {
            self.mouse.release(button).await?;
        }
        Ok(())
    }

    /// Puts the pointer at a place on the machine's screen, in its pixels.
    pub async fn moved_to(&self, [x, y]: [f32; 2]) -> zbus::Result<()> {
        self.mouse.set_abs_position(x as u32, y as u32).await
    }

    pub async fn moved_by(&mut self, by: [f32; 2]) -> zbus::Result<()> {
        match whole(&mut self.moved, by) {
            [0, 0] => Ok(()),
            [x, y] => self.mouse.rel_motion(x, y).await,
        }
    }

    pub async fn button(&mut self, code: u32, pressed: bool) -> zbus::Result<()> {
        let Some(button) = button(code) else {
            return Ok(());
        };
        if pressed {
            self.buttons.insert(button);
            self.mouse.press(button).await
        } else if self.buttons.remove(&button) {
            self.mouse.release(button).await
        } else {
            Ok(())
        }
    }

    /// Turns the wheel by notches to the right and down.
    pub async fn scroll(&mut self, by: [f32; 2]) -> zbus::Result<()> {
        let [right, down] = whole(&mut self.scrolled, by);
        let sideways = if right > 0 { WHEEL_RIGHT } else { WHEEL_LEFT };
        let upright = if down > 0 { WHEEL_DOWN } else { WHEEL_UP };
        for (wheel, notches) in [(upright, down), (sideways, right)] {
            for _ in 0..notches.abs() {
                self.mouse.press(wheel).await?;
                self.mouse.release(wheel).await?;
            }
        }
        Ok(())
    }
}

/// Adds to what's left over from before, and takes out the whole steps.
fn whole(left: &mut [f32; 2], by: [f32; 2]) -> [i32; 2] {
    std::array::from_fn(|axis| {
        let total = left[axis] + by[axis];
        left[axis] = total.fract();
        total.trunc() as i32
    })
}
