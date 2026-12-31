use std::path::Path;

use luft_app::dbus;
use serde::Deserialize;
use specta::Type;
use zbus::Proxy;

const SOUNDS_PATH: &str = "/com/lantharos/Roof/Sounds";
const SOUNDS: &str = "com.lantharos.Roof.Sounds";

#[derive(Deserialize, Type)]
pub struct Sound {
    name: String,
}

impl From<&str> for Sound {
    fn from(name: &str) -> Self {
        Self { name: name.into() }
    }
}

pub enum Verdict {
    Playable,
    TooLong,
    Unplayable,
}

async fn sounds() -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::session().await?, SOUNDS, SOUNDS_PATH, SOUNDS)
        .await
        .map_err(dbus::failed)
}

async fn call(method: &str, Sound { name }: Sound) -> Result<(), String> {
    sounds()
        .await?
        .call::<_, _, ()>(method, &(name,))
        .await
        .map_err(dbus::failed)
}

pub async fn check(path: &Path) -> Result<Verdict, String> {
    let verdict: String = sounds()
        .await?
        .call("Check", &(path.to_string_lossy(),))
        .await
        .map_err(dbus::failed)?;
    Ok(match verdict.as_str() {
        "playable" => Verdict::Playable,
        "too-long" => Verdict::TooLong,
        _ => Verdict::Unplayable,
    })
}

pub async fn preview(sound: Sound) -> Result<(), String> {
    call("Preview", sound).await
}

pub async fn play(sound: Sound) -> Result<(), String> {
    call("Play", sound).await
}
