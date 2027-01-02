use luft_app::dbus::{self, failed};
use zbus::Proxy;

const NAME: &str = "com.lantharos.Luft.Post";
const PATH: &str = "/com/lantharos/Luft/Post";

async fn post() -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::session().await?, NAME, PATH, NAME)
        .await
        .map_err(failed)
}

/// What others nearby know this computer as.
pub async fn name() -> Result<String, String> {
    post().await?.get_property("Alias").await.map_err(failed)
}

pub async fn start_pairing() -> Result<String, String> {
    post()
        .await?
        .call("StartPairing", &())
        .await
        .map_err(failed)
}

pub async fn stop_pairing() -> Result<(), String> {
    post().await?.call("StopPairing", &()).await.map_err(failed)
}
