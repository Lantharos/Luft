use adler::{App, Event, State, command};
use magpie_lib::mpris::{MediaAction, Mpris, Playback};

/// What the media controls of the desktop ask for.
pub static MEDIA: Event<MediaAction> = Event::new("media");

pub fn mpris(app: &App) -> Mpris {
    let app = app.clone();
    Mpris::new(move |action| match action {
        MediaAction::Raise => app.present(),
        action => app.emit(&MEDIA, action),
    })
}

/// Tells the desktop what plays.
#[command]
pub async fn report_playback(mpris: State<Mpris>, playback: Playback) -> Result<(), String> {
    mpris.update(playback).await
}

/// Takes the media controls away.
#[command]
pub async fn end_playback(mpris: State<Mpris>) -> Result<(), String> {
    mpris.clear().await
}
