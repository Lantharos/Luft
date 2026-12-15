use std::fs::File;
use std::os::fd::AsFd;
use std::os::unix::fs::FileExt;

use reis::event::Keymap;
use xkbcommon::xkb;

const EVDEV_OFFSET: u32 = 8;
const SHIFTED: u32 = 1;

pub struct Keys {
    keymap: xkb::Keymap,
    shift: Option<u32>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Press {
    pub key: u32,
    pub shift: Option<u32>,
}

impl Keys {
    pub fn read(keymap: &Keymap) -> Option<Self> {
        let context = xkb::Context::new(xkb::CONTEXT_NO_FLAGS);
        let file = File::from(keymap.fd.as_fd().try_clone_to_owned().ok()?);
        let mut text = vec![0; keymap.size as usize];
        file.read_exact_at(&mut text, 0).ok()?;
        let text = String::from_utf8(text).ok()?;
        let keymap = xkb::Keymap::new_from_string(
            &context,
            text.trim_end_matches('\0').to_owned(),
            xkb::KEYMAP_FORMAT_TEXT_V1,
            xkb::KEYMAP_COMPILE_NO_FLAGS,
        )?;
        let mut keys = Self {
            keymap,
            shift: None,
        };
        keys.shift = keys.find(xkb::Keysym::Shift_L).map(|(key, _)| key);
        Some(keys)
    }

    pub fn press(&self, keysym: u32) -> Option<Press> {
        let (key, level) = self.find(xkb::Keysym::new(keysym))?;
        let shift = match level {
            0 => None,
            SHIFTED => Some(self.shift?),
            _ => return None,
        };
        Some(Press { key, shift })
    }

    fn find(&self, wanted: xkb::Keysym) -> Option<(u32, u32)> {
        let first = self.keymap.min_keycode().raw();
        let last = self.keymap.max_keycode().raw();
        (0..=SHIFTED).find_map(|level| {
            (first..=last).find_map(|code| {
                self.keymap
                    .key_get_syms_by_level(xkb::Keycode::new(code), 0, level)
                    .contains(&wanted)
                    .then(|| (code - EVDEV_OFFSET, level))
            })
        })
    }
}
