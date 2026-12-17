use gio::prelude::*;
use luft_app::apps::{App, notifications};
use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Serialize, Type)]
pub struct AppSound {
    app: App,
    sound: String,
}

#[derive(Deserialize, Type)]
pub struct SoundChoice {
    desktop: String,
    sound: String,
}

fn rules(desktop: &str) -> gio::Settings {
    notifications::rules_for(&notifications::child_of(desktop))
}

pub fn list() -> Vec<AppSound> {
    super::startup::installed_apps()
        .into_iter()
        .map(|app| AppSound {
            sound: rules(&app.id).string("sound").to_string(),
            app,
        })
        .collect()
}

pub fn set(SoundChoice { desktop, sound }: SoundChoice) -> Result<(), String> {
    rules(&desktop)
        .set_string("sound", &sound)
        .map_err(|error| error.to_string())?;
    gio::Settings::sync();
    Ok(())
}
