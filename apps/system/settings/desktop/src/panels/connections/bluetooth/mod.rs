pub mod actions;
pub mod agent;
pub mod rfkill;
pub mod signals;
mod snapshot;
pub mod windows;

use luft_app::dbus;
use luft_app::dbus::objects::Objects;
use luft_i18n::t;
use zbus::fdo::DBusProxy;
use zbus::names::BusName;

use super::network;
use snapshot::Adapter;
pub use snapshot::Bluetooth;

use crate::L10N;

const SERVICE: &str = "org.bluez";
const ADAPTER: &str = "org.bluez.Adapter1";
const DEVICE: &str = "org.bluez.Device1";
const BATTERY: &str = "org.bluez.Battery1";

pub async fn bluetooth() -> Result<Bluetooth, String> {
    Ok(snapshot::build(
        &Objects::fetch(dbus::system().await?, SERVICE, "/").await?,
    ))
}

async fn running(connection: &zbus::Connection) -> Option<bool> {
    let bus = DBusProxy::new(connection).await.ok()?;
    bus.name_has_owner(BusName::from_static_str(SERVICE).ok()?)
        .await
        .ok()
}

pub async fn present() -> bool {
    if rfkill::hard_blocked() {
        return true;
    }
    let Ok(connection) = dbus::system().await else {
        return false;
    };
    running(connection).await.unwrap_or(false)
        && Objects::fetch(connection, SERVICE, "/")
            .await
            .is_ok_and(|objects| objects.implementing(ADAPTER).next().is_some())
}

pub async fn adapter() -> Result<Adapter, String> {
    bluetooth()
        .await?
        .adapter
        .ok_or_else(|| t!(L10N, "desktop-bluetooth-no-adapter"))
}
