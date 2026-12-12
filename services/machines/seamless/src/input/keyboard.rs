//! The keyboard in a guest window: keys go to Windows by scan code, so its
//! own layout applies, and repeat here, since Windows doesn't repeat keys
//! it's sent. Focus follows the desktop's both ways.

use std::time::Duration;

use luft_machines::seamless::FromHost;
use smithay_client_toolkit::dispatch2::Dispatch2;
use smithay_client_toolkit::reexports::calloop::timer::{TimeoutAction, Timer};
use wayland_client::protocol::wl_keyboard::{self, KeyState, WlKeyboard};
use wayland_client::{Connection, Proxy, QueueHandle, WEnum};

use super::scancodes::{is_modifier, scancode};
use crate::state::Seamless;

/// How long focus may be away before Windows hears of it, so moving it
/// between two of its windows doesn't blur them.
const BLUR_AFTER: Duration = Duration::from_millis(150);

pub struct KeyboardData;

impl Seamless {
    fn key(&mut self, key: u32, pressed: bool) {
        if let Some((scancode, extended)) = scancode(key) {
            self.say(&FromHost::Key {
                scancode,
                extended,
                pressed,
            });
        }
    }

    fn focused(&mut self, id: u64, serial: u32) {
        let id = self.toplevel_of(id);
        self.input.focus = Some(id);
        self.input.focus_serial = serial;
        if let Some(blurring) = self.input.blurring.take() {
            self.events.remove(blurring);
        }
        if self.input.said_focus != Some(id) {
            self.input.said_focus = Some(id);
            self.say(&FromHost::Focus { id });
        }
        self.offer_clipboard();
        self.read_clipboard();
    }

    fn unfocused(&mut self) {
        self.input.focus = None;
        for key in std::mem::take(&mut self.input.held) {
            self.key(key, false);
        }
        self.stop_repeating();
        let timer = Timer::from_duration(BLUR_AFTER);
        self.input.blurring = self
            .events
            .insert_source(timer, |_, (), state| {
                state.input.blurring = None;
                if state.input.focus.is_none() && state.input.said_focus.take().is_some() {
                    state.say(&FromHost::Blur);
                }
                TimeoutAction::Drop
            })
            .ok();
    }

    /// The toplevel a popup belongs to, or the window itself.
    fn toplevel_of(&self, mut id: u64) -> u64 {
        while let Some(shown) = self
            .shown
            .get(&id)
            .filter(|shown| shown.toplevel().is_none())
        {
            match shown.surface.parent {
                Some(parent) => id = parent,
                None => break,
            }
        }
        id
    }

    fn typed(&mut self, serial: u32, key: u32, pressed: bool) {
        self.input.serial = serial;
        if pressed {
            self.input.held.push(key);
        } else {
            self.input.held.retain(|held| *held != key);
        }
        self.key(key, pressed);
        if pressed && !is_modifier(key) {
            self.start_repeating(key);
        } else if self
            .input
            .repeating
            .is_some_and(|(repeating, _)| repeating == key)
        {
            self.stop_repeating();
        }
    }

    fn start_repeating(&mut self, key: u32) {
        self.stop_repeating();
        let Some(interval) = self.input.repeat.interval else {
            return;
        };
        let timer = Timer::from_duration(self.input.repeat.delay);
        let token = self.events.insert_source(timer, move |_, (), state| {
            state.key(key, true);
            TimeoutAction::ToDuration(interval)
        });
        if let Ok(token) = token {
            self.input.repeating = Some((key, token));
        }
    }

    fn stop_repeating(&mut self) {
        if let Some((_, token)) = self.input.repeating.take() {
            self.events.remove(token);
        }
    }
}

impl Dispatch2<WlKeyboard, Seamless> for KeyboardData {
    fn event(
        &self,
        state: &mut Seamless,
        _: &WlKeyboard,
        event: wl_keyboard::Event,
        _: &Connection,
        _: &QueueHandle<Seamless>,
    ) {
        match event {
            wl_keyboard::Event::Enter {
                serial, surface, ..
            } => {
                if let Some(id) = state.window_of(&surface.id()) {
                    state.focused(id, serial);
                }
            }
            wl_keyboard::Event::Leave { .. } => state.unfocused(),
            wl_keyboard::Event::Key {
                serial,
                key,
                state: WEnum::Value(pressed),
                ..
            } if pressed != KeyState::Repeated => {
                state.typed(serial, key, pressed == KeyState::Pressed)
            }
            wl_keyboard::Event::RepeatInfo { rate, delay } => {
                state.input.repeat.delay = Duration::from_millis(u64::from(delay.max(0) as u32));
                state.input.repeat.interval =
                    (rate > 0).then(|| Duration::from_secs(1) / rate as u32);
            }
            _ => {}
        }
    }
}
