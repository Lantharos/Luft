use std::fs::File;
use std::os::fd::AsFd;
use std::os::unix::fs::FileExt;

use reis::event::Keymap;
use xkbcommon::xkb;

const EVDEV_OFFSET: u32 = 8;
/// XKB has a second AltGr here, which no keyboard and no app knows.
const UNASSIGNED: u32 = 84;
const MOST_MASKS: usize = 16;

/// A key that holds modifiers while it's down, such as Shift or AltGr.
struct Holder {
    key: u32,
    mask: xkb::ModMask,
}

/// The keys that type each character in the layout Kestrel types with.
pub struct Keys {
    keymap: xkb::Keymap,
    layout: xkb::LayoutIndex,
    holders: Vec<Holder>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Press {
    pub key: u32,
    pub holding: Vec<u32>,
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
        Some(Self::new(keymap))
    }

    fn new(keymap: xkb::Keymap) -> Self {
        let mut keys = Self {
            keymap,
            layout: 0,
            holders: Vec::new(),
        };
        keys.holders = keys.find_holders();
        keys
    }

    pub fn use_layout(&mut self, layout: xkb::LayoutIndex) {
        if layout != self.layout {
            self.layout = layout;
            self.holders = self.find_holders();
        }
    }

    pub fn press(&self, keysym: u32) -> Option<Press> {
        let wanted = xkb::Keysym::new(keysym);
        let levels = self
            .codes()
            .map(|code| self.keymap.num_levels_for_key(code, self.layout))
            .max()?;
        (0..levels).find_map(|level| {
            self.codes()
                .filter(|&code| {
                    self.keymap
                        .key_get_syms_by_level(code, self.layout, level)
                        .contains(&wanted)
                })
                .find_map(|code| {
                    Some(Press {
                        key: code.raw() - EVDEV_OFFSET,
                        holding: self.reaching(code, level)?,
                    })
                })
        })
    }

    fn codes(&self) -> impl Iterator<Item = xkb::Keycode> + use<> {
        let first = self.keymap.min_keycode().raw().max(EVDEV_OFFSET);
        (first..=self.keymap.max_keycode().raw()).map(xkb::Keycode::new)
    }

    fn reaching(&self, code: xkb::Keycode, level: xkb::LevelIndex) -> Option<Vec<u32>> {
        let mut masks = [0; MOST_MASKS];
        let count = self
            .keymap
            .key_get_mods_for_level(code, self.layout, level, &mut masks);
        masks[..count]
            .iter()
            .filter_map(|&mask| self.holding(mask))
            .min_by_key(Vec::len)
    }

    fn holding(&self, mask: xkb::ModMask) -> Option<Vec<u32>> {
        let mut missing = mask;
        let mut keys = Vec::new();
        while missing != 0 {
            let holder = self
                .holders
                .iter()
                .find(|holder| holder.mask & missing != 0 && holder.mask & !mask == 0)?;
            missing &= !holder.mask;
            keys.push(holder.key);
        }
        Some(keys)
    }

    fn find_holders(&self) -> Vec<Holder> {
        let mut state = xkb::State::new(&self.keymap);
        self.codes()
            .filter_map(|code| {
                state.update_mask(0, 0, 0, 0, 0, self.layout);
                state.update_key(code, xkb::KeyDirection::Down);
                let mask = state.serialize_mods(xkb::STATE_MODS_DEPRESSED);
                state.update_key(code, xkb::KeyDirection::Up);
                let left = state.serialize_mods(xkb::STATE_MODS_EFFECTIVE);
                let key = code.raw() - EVDEV_OFFSET;
                (mask != 0 && left == 0 && key != UNASSIGNED).then_some(Holder { key, mask })
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LEFT_SHIFT: u32 = 42;
    const ALT_GR: u32 = 100;
    const KEY_Q: u32 = 16;
    const KEY_Y: u32 = 21;
    const KEY_7: u32 = 8;

    fn keys(layouts: &str) -> Keys {
        let context = xkb::Context::new(xkb::CONTEXT_NO_FLAGS);
        let keymap = xkb::Keymap::new_from_names(
            &context,
            "",
            "",
            layouts,
            "",
            None,
            xkb::KEYMAP_COMPILE_NO_FLAGS,
        )
        .expect("the layouts are installed");
        Keys::new(keymap)
    }

    fn press(key: u32, holding: &[u32]) -> Option<Press> {
        Some(Press {
            key,
            holding: holding.to_vec(),
        })
    }

    #[test]
    fn holds_the_modifiers_a_character_needs() {
        let german = keys("de");
        let q = xkb::Keysym::q.raw();
        assert_eq!(german.press(q), press(KEY_Q, &[]));
        assert_eq!(
            german.press(xkb::Keysym::Q.raw()),
            press(KEY_Q, &[LEFT_SHIFT])
        );
        assert_eq!(german.press(xkb::Keysym::at.raw()), press(KEY_Q, &[ALT_GR]));
        let brace = xkb::Keysym::braceleft.raw();
        assert_eq!(german.press(brace), press(KEY_7, &[ALT_GR]));
    }

    #[test]
    fn types_with_the_layout_in_use() {
        let mut both = keys("us,de");
        let z = xkb::Keysym::z.raw();
        assert_ne!(both.press(z), press(KEY_Y, &[]));
        both.use_layout(1);
        assert_eq!(both.press(z), press(KEY_Y, &[]));
        assert_eq!(both.press(xkb::Keysym::at.raw()), press(KEY_Q, &[ALT_GR]));
    }
}
