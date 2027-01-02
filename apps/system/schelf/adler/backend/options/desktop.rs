use adler::{State, Type, command};
use gio::SettingsSchemaSource;
use gio::prelude::*;
use gio_unix::DesktopAppInfo;
use luft_software::http::missing;
use serde::{Deserialize, Serialize};

use super::super::preview;
use super::super::queue::plans::Plans;

const SCHEMA: &str = "com.lantharos.luft";

/// Where an app is in Start, and how its windows open.
#[derive(Serialize, Type)]
pub struct DesktopOptions {
    pinned: bool,
    floating: bool,
    transparent: bool,
}

#[derive(Deserialize, Type, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum DesktopOption {
    Pinned,
    Floating,
    Transparent,
}

impl DesktopOption {
    /// The setting that lists the apps it's on for.
    fn key(self) -> &'static str {
        match self {
            Self::Pinned => "favorite-apps",
            Self::Floating => "floating-apps",
            Self::Transparent => "see-through-apps",
        }
    }
}

fn settings(plans: &Plans, desktop: &str) -> Result<gio::Settings, String> {
    if !plans.desktop_allowed() || DesktopAppInfo::new(desktop).is_none() {
        return Err(missing());
    }
    SettingsSchemaSource::default()
        .and_then(|source| source.lookup(SCHEMA, true))
        .map(|schema| gio::Settings::new_full(&schema, None::<&gio::SettingsBackend>, None))
        .ok_or_else(missing)
}

fn read(settings: &gio::Settings, desktop: &str) -> DesktopOptions {
    let on = |option: DesktopOption| settings.strv(option.key()).iter().any(|app| app == desktop);
    DesktopOptions {
        pinned: on(DesktopOption::Pinned),
        floating: on(DesktopOption::Floating),
        transparent: on(DesktopOption::Transparent),
    }
}

/// How the app with this menu entry is set up on the desktop.
#[command]
pub fn desktop_options(plans: State<Plans>, desktop: String) -> Result<DesktopOptions, String> {
    Ok(read(&settings(&plans, &desktop)?, &desktop))
}

#[command]
pub fn set_desktop_option(
    plans: State<Plans>,
    desktop: String,
    option: DesktopOption,
    on: bool,
) -> Result<DesktopOptions, String> {
    preview::refuse()?;
    let settings = settings(&plans, &desktop)?;
    let listed = settings.strv(option.key());
    let mut apps: Vec<_> = listed
        .iter()
        .map(|app| app.as_str())
        .filter(|app| *app != desktop)
        .collect();
    if on {
        apps.push(&desktop);
    }
    settings
        .set_strv(option.key(), apps)
        .map_err(|error| error.to_string())?;
    Ok(read(&settings, &desktop))
}
