pub mod compile;
pub mod dead;
pub mod keys;
mod klc;
mod meta;
mod registry;
mod store;
pub mod symbol;
pub mod symbols;

use std::fs;
use std::path::Path;

use luft_i18n::t;
use serde::{Deserialize, Serialize};

use crate::compose::sequences;
use crate::compose::system as composed;
use crate::l10n::L10N;
use crate::paths;
use compile::Keys;
pub use dead::DeadKey;
use meta::Options;
pub use registry::{LayoutEntry, system};
use store::Draft;
pub use store::{Origin, create_from, free_keysym, list, open, remove, save, view};
use symbol::Symbol;

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Layout {
    pub id: String,
    pub name: String,
    pub short: String,
    pub language: String,
    pub base: Option<String>,
    pub keys: Keys,
    pub dead: Vec<DeadKey>,
    pub options: Options,
}

#[derive(Deserialize)]
pub struct Describe {
    keysym: Option<String>,
    text: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Export {
    Symbols,
    Keymap,
    Compose,
    Klc,
}

/// A dead key every layout can have, and what the system makes of it.
#[derive(Serialize)]
pub struct StandardDeadKey {
    #[serde(flatten)]
    symbol: Symbol,
    #[serde(flatten)]
    table: composed::SystemTable,
}

pub fn dead_keys() -> Vec<StandardDeadKey> {
    symbol::dead_keys()
        .into_iter()
        .map(|symbol| StandardDeadKey {
            table: composed::table(&symbol.keysym),
            symbol,
        })
        .collect()
}

/// What a key sends for the name of a symbol, or for a character.
pub fn describe(Describe { keysym, text }: &Describe) -> Result<Symbol, String> {
    keysym
        .as_deref()
        .and_then(Symbol::from_name)
        .or_else(|| text.as_deref().and_then(Symbol::from_text))
        .ok_or_else(|| t!(L10N, "keyboards-untypeable"))
}

pub fn import_path(path: &Path) -> Result<Layout, String> {
    let bytes = fs::read(path).map_err(|error| error.to_string())?;
    let file_name = path
        .file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_default();
    let is_klc = path
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("klc"));
    let text = klc::decode(&bytes);
    let (name, keys, dead) = if is_klc || text.contains("SHIFTSTATE") {
        let parsed = klc::parse(&text)?;
        (parsed.name, parsed.keys, parsed.dead)
    } else {
        let compiled = if text.contains("xkb_keymap") {
            compile::keymap(text)?
        } else {
            compile::symbols(&text)?
        };
        (compiled.name(), compiled.keys(), Vec::new())
    };
    let name = if name.trim().is_empty() {
        file_name
    } else {
        name
    };
    store::create(Draft {
        name,
        base: None,
        keys,
        short: String::new(),
        language: String::new(),
        dead,
        options: Options::default(),
    })
}

/// A layout as a file, and what to call it.
pub fn contents(id: &str, format: Export) -> Result<(Vec<u8>, String), String> {
    Ok(match format {
        Export::Symbols => (
            fs::read(paths::user_symbols().join(id)).map_err(|error| error.to_string())?,
            id.to_owned(),
        ),
        Export::Keymap => (
            compile::layout(id)?.text().into_bytes(),
            format!("{id}.xkb"),
        ),
        Export::Compose => (
            sequences::of(&store::open(id)?).into_bytes(),
            format!("{id}.XCompose"),
        ),
        Export::Klc => (
            klc::encode(&klc::write(&store::open(id)?)),
            format!("{id}.klc"),
        ),
    })
}
