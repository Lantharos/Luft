use std::fs;

use luft_app::files;
use luft_i18n::t;
use serde::{Deserialize, Serialize};
use specta::Type;

use super::definition::{self, Method};
use crate::files::Export;
use crate::l10n::L10N;
use crate::library::Made;
use crate::{ibus, paths, sources};

pub const ENGINE_PREFIX: &str = "keyboards:";

const SECTIONS: [&str; 3] = ["rules", "words", "sequences"];

#[derive(Serialize, Clone, PartialEq, Type)]
pub struct MethodEntry {
    pub id: String,
    pub name: String,
    pub label: String,
    pub language: String,
}

/// An input method and the name of its file.
#[derive(Serialize, Deserialize, Type)]
pub struct SavedMethod {
    pub id: String,
    #[serde(flatten)]
    pub method: Method,
}

#[derive(Deserialize)]
struct Header {
    name: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    language: String,
}

fn header(text: &str) -> Option<Header> {
    let end = text
        .lines()
        .position(|line| {
            SECTIONS
                .iter()
                .any(|section| line.trim_start().starts_with(section))
        })
        .unwrap_or(usize::MAX);
    let head: Vec<&str> = text.lines().take(end).collect();
    toml::from_str(&head.join("\n")).ok()
}

pub fn engine_name(id: &str) -> String {
    format!("{ENGINE_PREFIX}{id}")
}

pub fn list() -> Vec<MethodEntry> {
    let Ok(entries) = fs::read_dir(paths::methods()) else {
        return Vec::new();
    };
    let mut methods: Vec<MethodEntry> = entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            if path.extension()? != "toml" {
                return None;
            }
            let id = path.file_stem()?.to_str()?.to_owned();
            let header = header(&fs::read_to_string(&path).ok()?)?;
            Some(MethodEntry {
                id,
                name: header.name,
                label: header.label,
                language: header.language,
            })
        })
        .collect();
    methods.sort_by_cached_key(|method| method.name.to_lowercase());
    methods
}

pub fn open(id: &str) -> Result<SavedMethod, String> {
    Ok(SavedMethod {
        id: id.to_owned(),
        method: definition::load(id)?,
    })
}

/// Makes an input method that types nothing yet.
pub fn create_named(name: &str) -> Result<Made, String> {
    create(Method::named(name))
}

pub fn create(mut method: Method) -> Result<Made, String> {
    method.name = method.name.trim().to_owned();
    if method.name.is_empty() {
        return Err(t!(L10N, "keyboards-method-unnamed"));
    }
    let id = paths::unique(&paths::slug(&method.name), |candidate| {
        definition::file(candidate).exists()
    });
    let stored = SavedMethod { id, method };
    save(&stored)?;
    Ok(Made::method(stored.id))
}

pub fn save(stored: &SavedMethod) -> Result<(), String> {
    let file = definition::file(&stored.id);
    let before = fs::read_to_string(&file).ok().as_deref().and_then(header);
    files::replace(&file, stored.method.to_text().as_bytes()).map_err(|error| error.to_string())?;
    let listed = before.is_some_and(|before| {
        before.name == stored.method.name
            && before.label == stored.method.label
            && before.language == stored.method.language
    });
    if !listed {
        ibus::reread();
    }
    Ok(())
}

/// An input method as a file to save.
pub fn export(id: &str) -> Result<Export, String> {
    Ok(Export {
        name: format!("{id}.toml"),
        contents: definition::load(id)?.to_text().into_bytes(),
    })
}

pub fn remove(id: &str) -> Result<(), String> {
    sources::remove(&Made::method(id))?;
    fs::remove_file(definition::file(id)).map_err(|error| error.to_string())?;
    let _ = fs::remove_file(paths::learned().join(format!("{id}.json")));
    ibus::reread();
    Ok(())
}
