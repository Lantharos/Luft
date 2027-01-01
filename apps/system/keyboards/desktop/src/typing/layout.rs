use xkbcommon::xkb;

use crate::compose::{sequences, system};
use crate::layout::{Layout, compile, symbols};

const LOCALE_SEQUENCES: &str = "include \"%L\"\n";

/// Types with a layout as it is right now, before it’s saved.
#[derive(Default)]
pub struct TryLayout(Option<Keyboard>);

struct Keyboard {
    keymap: xkb::Keymap,
    state: xkb::State,
    compose: Option<xkb::compose::State>,
}

/// What dead keys and Compose make, in this language and with the layout’s own.
fn compose_state(sequences: &str) -> Option<xkb::compose::State> {
    let context = xkb::Context::new(xkb::CONTEXT_NO_FLAGS);
    let table = xkb::compose::Table::new_from_buffer(
        &context,
        format!("{LOCALE_SEQUENCES}{sequences}"),
        &system::locale().to_string_lossy(),
        xkb::compose::FORMAT_TEXT_V1,
        xkb::compose::COMPILE_NO_FLAGS,
    )
    .ok()?;
    Some(xkb::compose::State::new(
        &table,
        xkb::compose::STATE_NO_FLAGS,
    ))
}

impl Keyboard {
    fn press(&mut self, name: &str, down: bool) -> String {
        let Some(key) = self.keymap.key_by_name(name) else {
            return String::new();
        };
        if !down {
            self.state.update_key(key, xkb::KeyDirection::Up);
            return String::new();
        }
        let keysym = self.state.key_get_one_sym(key);
        let typed = self.state.key_get_utf8(key);
        self.state.update_key(key, xkb::KeyDirection::Down);
        let Some(compose) = self.compose.as_mut() else {
            return typed;
        };
        if compose.feed(keysym) == xkb::compose::FeedResult::Ignored {
            return typed;
        }
        match compose.status() {
            xkb::compose::Status::Composed => {
                let text = compose.utf8().unwrap_or_default();
                compose.reset();
                text
            }
            xkb::compose::Status::Nothing => typed,
            _ => String::new(),
        }
    }
}

impl TryLayout {
    pub fn load(&mut self, layout: &Layout) -> Result<(), String> {
        let compiled = compile::symbols(&symbols::write(layout))?;
        self.0 = Some(Keyboard {
            state: xkb::State::new(&compiled.keymap),
            keymap: compiled.keymap,
            compose: compose_state(&sequences::of(layout)),
        });
        Ok(())
    }

    /// What a key types, which is nothing when it’s let go.
    pub fn key(&mut self, name: &str, down: bool) -> String {
        self.0
            .as_mut()
            .map(|keyboard| keyboard.press(name, down))
            .unwrap_or_default()
    }
}
