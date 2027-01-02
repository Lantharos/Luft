pub(crate) mod compile;
pub(crate) mod dead;
pub(crate) mod keys;
mod klc;
mod meta;
mod registry;
pub(crate) mod sign;
mod store;
pub(crate) mod symbols;

use std::fs;
use std::path::Path;

use luft_i18n::t;
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::compose::sequences;
use crate::compose::system::{self as composed, SystemTable};
use crate::files::Export;
use crate::l10n::L10N;
use crate::library::Made;
use crate::paths;
use compile::Keys;
pub use dead::{DeadKey, Pair};
use meta::Options;
pub use registry::{LayoutEntry, system};
pub use sign::Sign;
use store::Draft;
pub use store::{Viewed, create_from, free_keysym, list, open, remove, save, view};

#[derive(Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Layout {
    pub id: String,
    pub name: String,
    pub short: String,
    pub language: String,
    /// The layout it was made out of, which fills in the keys it leaves alone.
    pub base: Option<String>,
    pub keys: Keys,
    /// Its own dead keys.
    pub dead: Vec<DeadKey>,
    pub options: Options,
}

/// A kind of file a layout can be saved as.
#[derive(Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum LayoutFormat {
    Symbols,
    Keymap,
    Compose,
    Klc,
}

/// A dead key every layout can have, and what the system makes of it.
#[derive(Serialize, Type)]
pub struct StandardDeadKey {
    keysym: String,
    symbol: String,
    spacing: String,
    pairs: Vec<Pair>,
}

pub fn dead_keys() -> Vec<StandardDeadKey> {
    sign::dead_keys()
        .into_iter()
        .map(|Sign { keysym, text, .. }| {
            let SystemTable { spacing, pairs } = composed::table(&keysym);
            StandardDeadKey {
                keysym,
                symbol: text,
                spacing,
                pairs,
            }
        })
        .collect()
}

/// What a key has to send to type a character.
pub fn sign_for(text: &str) -> Result<Sign, String> {
    Sign::from_text(text).ok_or_else(|| t!(L10N, "keyboards-untypeable"))
}

pub fn import_path(path: &Path) -> Result<Made, String> {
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

/// A layout as a file to save.
pub fn export(id: &str, format: LayoutFormat) -> Result<Export, String> {
    let (contents, name) = match format {
        LayoutFormat::Symbols => (
            fs::read(paths::user_symbols().join(id)).map_err(|error| error.to_string())?,
            id.to_owned(),
        ),
        LayoutFormat::Keymap => (
            compile::layout(id)?.text().into_bytes(),
            format!("{id}.xkb"),
        ),
        LayoutFormat::Compose => (
            sequences::of(&store::open(id)?).into_bytes(),
            format!("{id}.XCompose"),
        ),
        LayoutFormat::Klc => (
            klc::encode(&klc::write(&store::open(id)?)),
            format!("{id}.klc"),
        ),
    };
    Ok(Export { name, contents })
}
