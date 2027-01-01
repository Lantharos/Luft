use gio::prelude::*;
use luft_i18n::t;

use crate::l10n::L10N;

const SCHEMA: &str = "org.gnome.desktop.input-sources";
const SOURCES: &str = "sources";

/// What kind of source it is, and its name there.
pub type Source = (String, String);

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

/// Tells `listener` what the person types with, now and whenever that changes, on the calling
/// thread’s main loop and for as long as the result is kept.
pub fn watch(listener: impl Fn(&[Source]) + 'static) -> Option<gio::Settings> {
    let settings = settings().ok()?;
    settings.connect_changed(Some(SOURCES), {
        listener(&read(&settings));
        move |settings, _| listener(&read(settings))
    });
    Some(settings)
}

pub fn set(kind: &str, id: &str, used: bool) -> Result<(), String> {
    if used {
        add(kind, id)
    } else {
        remove(kind, id)
    }
}

fn add(kind: &str, id: &str) -> Result<(), String> {
    let settings = settings()?;
    let mut sources = read(&settings);
    if sources
        .iter()
        .any(|(existing, name)| existing == kind && name == id)
    {
        return Ok(());
    }
    sources.push((kind.into(), id.into()));
    write(&settings, sources)
}

pub fn remove(kind: &str, id: &str) -> Result<(), String> {
    let settings = settings()?;
    let sources = read(&settings);
    let kept: Vec<Source> = sources
        .iter()
        .filter(|(existing, name)| existing != kind || name != id)
        .cloned()
        .collect();
    if kept.len() == sources.len() {
        return Ok(());
    }
    write(&settings, kept)
}
