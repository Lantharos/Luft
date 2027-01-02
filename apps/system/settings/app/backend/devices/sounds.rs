use std::path::PathBuf;

use adler::{App, Builder, FileDialog, command, commands};
use luft_i18n::t;
use settings_lib::L10N;
use settings_lib::app_sounds::{self, AppSound};
use settings_lib::effects;
use settings_lib::effects::custom::{self, SoundSet};

use super::super::outside;

/// Plays a sound of the system, even while those are off.
#[command]
async fn play_sound(name: String) -> Result<(), String> {
    effects::preview(&name).await
}

/// Plays what changing the volume sounds like, unless that’s off.
#[command]
async fn play_volume_change() -> Result<(), String> {
    effects::play("audio-volume-change").await
}

/// Lets the person pick a file to play instead of a sound of the system.
#[command]
async fn choose_sound(app: App, name: String) -> adler::Result {
    let dialog = FileDialog::new()
        .title(t!(L10N, "desktop-sound-choose-title"))
        .filter(t!(L10N, "desktop-sound-filter"), custom::EXTENSIONS);
    if let Some(file) = app.choose_file(dialog).await? {
        custom::replace(name, &file).await?;
    }
    Ok(())
}

/// Plays the files in a folder that are named after the sounds they replace.
#[command]
async fn use_sound_set(folder: PathBuf, names: Vec<String>) -> Result<SoundSet, String> {
    custom::use_set(&folder, &names).await
}

#[command]
fn reset_sound(name: String) -> Result<(), String> {
    custom::reset(&name)
}

#[command]
fn reset_sounds() -> Result<(), String> {
    custom::reset_all()
}

/// The apps, with the sound each one’s notifications make.
#[command]
fn list_app_sounds() -> Vec<AppSound> {
    app_sounds::list()
}

#[command]
fn set_app_sound(app: String, sound: String) -> Result<(), String> {
    app_sounds::set(&app, &sound)
}

pub fn sounds(app: Builder) -> Builder {
    app.commands(outside(commands![
        play_sound,
        play_volume_change,
        choose_sound,
        use_sound_set,
        reset_sound,
        reset_sounds,
        list_app_sounds,
        set_app_sound,
    ]))
}
