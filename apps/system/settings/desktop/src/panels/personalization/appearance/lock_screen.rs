use luft_app::{Empty, dbus};
use zbus::Proxy;

const KESTREL: &str = "com.lantharos.Kestrel";
const PATH: &str = "/com/lantharos/Kestrel/Appearance";
const INTERFACE: &str = "com.lantharos.Kestrel.Appearance";

pub async fn edit(Empty {}: Empty) -> Result<(), String> {
    Proxy::new(dbus::session().await?, KESTREL, PATH, INTERFACE)
        .await
        .map_err(dbus::failed)?
        .call::<_, _, ()>("EditLockScreen", &())
        .await
        .map_err(dbus::failed)
}
