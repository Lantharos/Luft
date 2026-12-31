pub mod actions;
pub mod airplane;
pub mod certificate;
pub mod firewall;
pub mod profile;
mod saved;
mod snapshot;
pub mod vpn;
mod watch;

use luft_app::dbus;
use luft_app::dbus::objects::Objects;

pub use snapshot::Network;
pub use watch::{Failure, Observer};

const SERVICE: &str = "org.freedesktop.NetworkManager";
const MANAGER_PATH: &str = "/org/freedesktop/NetworkManager";
const SETTINGS_PATH: &str = "/org/freedesktop/NetworkManager/Settings";
const MANAGER: &str = "org.freedesktop.NetworkManager";
const SETTINGS: &str = "org.freedesktop.NetworkManager.Settings";
const CONNECTION: &str = "org.freedesktop.NetworkManager.Settings.Connection";
const DEVICE: &str = "org.freedesktop.NetworkManager.Device";
const WIRED: &str = "org.freedesktop.NetworkManager.Device.Wired";
const WIRELESS: &str = "org.freedesktop.NetworkManager.Device.Wireless";
const ACCESS_POINT: &str = "org.freedesktop.NetworkManager.AccessPoint";
const ACTIVE: &str = "org.freedesktop.NetworkManager.Connection.Active";

async fn objects() -> Result<Objects, String> {
    Objects::fetch(dbus::system().await?, SERVICE, "/org/freedesktop").await
}

/// Whether the computer has a Wi-Fi adapter, rather than only wired ones.
pub async fn has_wifi() -> bool {
    objects()
        .await
        .is_ok_and(|objects| snapshot::has_wifi(&objects))
}

pub async fn network() -> Result<Network, String> {
    let objects = objects().await?;
    watch::remember(&objects);
    Ok(snapshot::build(&objects).await)
}

pub async fn subscribe(events: impl Observer, scan: bool) -> Result<Network, String> {
    watch::open(&events);
    let network = network().await?;
    if scan && let Some(wifi) = &network.wifi {
        actions::scan(&wifi.device).await;
    }
    Ok(network)
}

pub fn close() {
    watch::close();
}

pub async fn remove(path: &str) -> Result<(), String> {
    saved::delete(path).await
}

pub async fn store_secrets_system_wide() -> Result<(), String> {
    for saved in saved::all(&objects().await?).await {
        if matches!(saved.kind, saved::Kind::Wifi { .. })
            && let Err(error) = profile::store_secret_system_wide(&saved.path).await
        {
            eprintln!("{}'s password stays with this account: {error}", saved.name);
        }
    }
    Ok(())
}
