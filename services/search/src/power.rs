use futures_util::StreamExt;
use luft_dbus_macros::introspect;
use zbus::{Connection, proxy};

use crate::index::Wake;

#[introspect]
#[proxy(
    interface = "org.freedesktop.UPower",
    default_service = "org.freedesktop.UPower",
    default_path = "/org/freedesktop/UPower"
)]
trait UPower {
    #[zbus(property)]
    fn on_battery(&self) -> zbus::Result<bool>;
}

pub async fn follow(wake: &Wake) -> zbus::Result<()> {
    let system = Connection::system().await?;
    let upower = UPowerProxy::new(&system).await?;
    let mut changes = upower.receive_on_battery_changed().await;
    wake.power(upower.on_battery().await.unwrap_or(false));
    while let Some(change) = changes.next().await {
        wake.power(change.get().await.unwrap_or(false));
    }
    Ok(())
}
