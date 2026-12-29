use luft_app::dbus::{self, failed};
use luft_app::launch::{self, Token};
use luft_app::{Commands, Empty};
use sabine::SabineWindow;
use serde::Serialize;
use specta::Type;
use zbus::Proxy;

const NAME: &str = "com.lantharos.Luft.Post";
const LOCALSEND: &str = "https://localsend.org";
const PATH: &str = "/com/lantharos/Luft/Post";

#[derive(Serialize, Type)]
pub struct PostState {
    alias: String,
    folder: String,
}

async fn post() -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::session().await?, NAME, PATH, NAME)
        .await
        .map_err(failed)
}

pub async fn state(Empty {}: Empty) -> Result<PostState, String> {
    let post = post().await?;
    Ok(PostState {
        alias: post.get_property("Alias").await.map_err(failed)?,
        folder: post.get_property("Folder").await.map_err(failed)?,
    })
}

pub async fn start_pairing(Empty {}: Empty) -> Result<String, String> {
    post()
        .await?
        .call("StartPairing", &())
        .await
        .map_err(failed)
}

pub async fn stop_pairing(Empty {}: Empty) -> Result<(), String> {
    post().await?.call("StopPairing", &()).await.map_err(failed)
}

pub fn get_localsend(Token { token }: Token) -> Result<(), String> {
    launch::open_web_link(LOCALSEND, token.as_deref())
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command_async("post_state", state)
        .command_async("post_start_pairing", start_pairing)
        .command_async("post_stop_pairing", stop_pairing)
        .command("post_get_localsend", get_localsend)
}
