use gio::prelude::*;
use luft_i18n::t;
use serde::Serialize;
use specta::Type;

use crate::l10n::L10N;
use crate::library::{Kind, Made};
use crate::method::{ENGINE_PREFIX, engine_name};

const SCHEMA: &str = "org.gnome.desktop.input-sources";
const SOURCES: &str = "sources";
const LAYOUT: &str = "xkb";
const METHOD: &str = "ibus";

/// The kind of a source, and its name there.
type Source = (String, String);

/// What the person types with.
#[derive(Serialize, Type)]
pub struct Sources {
    /// Every layout, the main one first.
    layouts: Vec<String>,
    /// The input methods that were made with Keyboards.
    methods: Vec<String>,
}

impl Sources {
    fn of(sources: &[Source]) -> Self {
        let named = |wanted: &'static str| {
            sources
                .iter()
                .filter(move |(kind, _)| kind == wanted)
                .map(|(_, name)| name.as_str())
        };
        Self {
            layouts: named(LAYOUT).map(str::to_owned).collect(),
            methods: named(METHOD)
                .filter_map(|name| name.strip_prefix(ENGINE_PREFIX))
                .map(str::to_owned)
                .collect(),
        }
    }
}

fn settings() -> Result<gio::Settings, String> {
    gio::SettingsSchemaSource::default()
        .and_then(|source| source.lookup(SCHEMA, true))
        .map(|_| gio::Settings::new(SCHEMA))
        .ok_or_else(|| t!(L10N, "keyboards-sources-unavailable"))
}

fn read(settings: &gio::Settings) -> Vec<Source> {
    settings.value(SOURCES).get().unwrap_or_default()
}

fn write(settings: &gio::Settings, sources: Vec<Source>) -> Result<(), String> {
    settings
        .set_value(SOURCES, &sources.to_variant())
        .map_err(|error| error.to_string())?;
    gio::Settings::sync();
    Ok(())
}

fn source(Made { kind, id }: &Made) -> Source {
    match kind {
        Kind::Layout => (LAYOUT.into(), id.clone()),
        Kind::Method => (METHOD.into(), engine_name(id)),
    }
}

/// Tells `listener` what the person types with, now and whenever that changes, on the calling
/// thread’s main loop and for as long as the result is kept.
pub fn watch(listener: impl Fn(Sources) + 'static) -> Option<gio::Settings> {
    let settings = settings().ok()?;
    listener(Sources::of(&read(&settings)));
    settings.connect_changed(Some(SOURCES), move |settings, _| {
        listener(Sources::of(&read(settings)));
    });
    Some(settings)
}

pub fn add(made: &Made) -> Result<(), String> {
    let settings = settings()?;
    let mut sources = read(&settings);
    let added = source(made);
    if sources.contains(&added) {
        return Ok(());
    }
    sources.push(added);
    write(&settings, sources)
}

pub fn remove(made: &Made) -> Result<(), String> {
    let settings = settings()?;
    let mut sources = read(&settings);
    let before = sources.len();
    let removed = source(made);
    sources.retain(|source| *source != removed);
    if sources.len() == before {
        return Ok(());
    }
    write(&settings, sources)
}
