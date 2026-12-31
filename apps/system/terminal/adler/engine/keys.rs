use libghostty_vt::error::Result;
use libghostty_vt::key::{Action, Encoder, Event, Key, Mods};
use serde::Deserialize;

use super::Terminal;

#[derive(Clone, Copy, Debug, Default, Deserialize)]
pub struct Held {
    pub shift: bool,
    pub ctrl: bool,
    pub alt: bool,
    #[serde(default)]
    pub logo: bool,
}

impl Held {
    pub fn mods(self) -> Mods {
        [
            (self.shift, Mods::SHIFT),
            (self.ctrl, Mods::CTRL),
            (self.alt, Mods::ALT),
            (self.logo, Mods::SUPER),
        ]
        .into_iter()
        .filter(|(held, _)| *held)
        .fold(Mods::empty(), |all, (_, one)| all | one)
    }
}

#[derive(Debug, Deserialize)]
pub struct Stroke {
    pub code: u32,
    pub text: Option<String>,
    pub base: Option<char>,
    pub pressed: bool,
    pub repeat: bool,
    #[serde(flatten)]
    pub held: Held,
}

pub struct Keys {
    encoder: Encoder<'static>,
    event: Event<'static>,
}

impl Keys {
    pub fn new() -> Result<Self> {
        Ok(Self {
            encoder: Encoder::new()?,
            event: Event::new()?,
        })
    }

    /// Writes what a key sends to the program. Many send nothing.
    pub fn press(&mut self, terminal: &Terminal, stroke: Stroke, out: &mut Vec<u8>) -> Result<()> {
        let mods = stroke.held.mods();
        let typed = stroke.text.is_some() && stroke.held.shift;
        let action = match (stroke.pressed, stroke.repeat) {
            (false, _) => Action::Release,
            (true, false) => Action::Press,
            (true, true) => Action::Repeat,
        };
        self.event
            .set_action(action)
            .set_key(key(stroke.code))
            .set_mods(mods)
            .set_consumed_mods(if typed { Mods::SHIFT } else { Mods::empty() })
            .set_unshifted_codepoint(stroke.base.unwrap_or('\0'))
            .set_utf8(stroke.text);
        self.send(terminal, out)
    }

    /// Presses and lets go of an arrow, for programs that scroll with them.
    pub fn arrow(&mut self, terminal: &Terminal, up: bool, out: &mut Vec<u8>) -> Result<()> {
        self.event
            .set_action(Action::Press)
            .set_key(if up { Key::ArrowUp } else { Key::ArrowDown })
            .set_mods(Mods::empty())
            .set_consumed_mods(Mods::empty())
            .set_unshifted_codepoint('\0')
            .set_utf8(None::<String>);
        self.send(terminal, out)
    }

    fn send(&mut self, terminal: &Terminal, out: &mut Vec<u8>) -> Result<()> {
        self.encoder
            .set_options_from_terminal(terminal)
            .encode_to_vec(&self.event, out)
    }
}

/// Which key a number the kernel gives it stands for.
fn key(code: u32) -> Key {
    use Key::*;
    const LOW: [Key; 89] = [
        Unidentified,
        Escape,
        Digit1,
        Digit2,
        Digit3,
        Digit4,
        Digit5,
        Digit6,
        Digit7,
        Digit8,
        Digit9,
        Digit0,
        Minus,
        Equal,
        Backspace,
        Tab,
        Q,
        W,
        E,
        R,
        T,
        Y,
        U,
        I,
        O,
        P,
        BracketLeft,
        BracketRight,
        Enter,
        ControlLeft,
        A,
        S,
        D,
        F,
        G,
        H,
        J,
        K,
        L,
        Semicolon,
        Quote,
        Backquote,
        ShiftLeft,
        Backslash,
        Z,
        X,
        C,
        V,
        B,
        N,
        M,
        Comma,
        Period,
        Slash,
        ShiftRight,
        NumpadMultiply,
        AltLeft,
        Space,
        CapsLock,
        F1,
        F2,
        F3,
        F4,
        F5,
        F6,
        F7,
        F8,
        F9,
        F10,
        NumLock,
        ScrollLock,
        Numpad7,
        Numpad8,
        Numpad9,
        NumpadSubtract,
        Numpad4,
        Numpad5,
        Numpad6,
        NumpadAdd,
        Numpad1,
        Numpad2,
        Numpad3,
        Numpad0,
        NumpadDecimal,
        Unidentified,
        Unidentified,
        IntlBackslash,
        F11,
        F12,
    ];
    const HIGH: [Key; 32] = [
        NumpadEnter,
        ControlRight,
        NumpadDivide,
        PrintScreen,
        AltRight,
        Unidentified,
        Home,
        ArrowUp,
        PageUp,
        ArrowLeft,
        ArrowRight,
        End,
        ArrowDown,
        PageDown,
        Insert,
        Delete,
        Unidentified,
        AudioVolumeMute,
        AudioVolumeDown,
        AudioVolumeUp,
        Power,
        NumpadEqual,
        Unidentified,
        Pause,
        Unidentified,
        NumpadComma,
        Unidentified,
        Unidentified,
        IntlYen,
        MetaLeft,
        MetaRight,
        ContextMenu,
    ];
    const FUNCTIONS: [Key; 12] = [F13, F14, F15, F16, F17, F18, F19, F20, F21, F22, F23, F24];
    let at = |keys: &[Key], first: u32| keys.get(code.checked_sub(first)? as usize).copied();
    at(&LOW, 0)
        .or_else(|| (code == 89).then_some(IntlRo))
        .or_else(|| at(&HIGH, 96))
        .or_else(|| at(&FUNCTIONS, 183))
        .unwrap_or(Unidentified)
}

#[cfg(test)]
mod tests {
    use super::{Key, key};

    #[test]
    fn keys_go_by_their_place_on_the_keyboard() {
        let expected = [
            (1, Key::Escape),
            (28, Key::Enter),
            (30, Key::A),
            (57, Key::Space),
            (88, Key::F12),
            (96, Key::NumpadEnter),
            (103, Key::ArrowUp),
            (111, Key::Delete),
            (119, Key::Pause),
            (127, Key::ContextMenu),
            (183, Key::F13),
        ];
        for (code, name) in expected {
            assert_eq!(key(code), name, "{code}");
        }
    }
}
