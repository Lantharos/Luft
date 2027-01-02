mod listing;
mod page;
pub mod unreviewed;

use luft_app::dbus;
use luft_software::system::packager;
use serde::Deserialize;
use zbus::{Proxy, Variant};

use listing::Listed;
pub use listing::{Extension, ExtensionSettingValue};
pub use page::PageSection;

const ROOF: &str = "com.lantharos.Roof.Extensions";
const PATH: &str = "/com/lantharos/Roof/Extensions";
const INTERFACE: &str = "com.lantharos.Roof.Extensions";

pub async fn proxy() -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::session().await?, ROOF, PATH, INTERFACE)
        .await
        .map_err(dbus::failed)
}

pub async fn list() -> Result<Vec<Extension>, String> {
    let listed: Vec<Listed> = proxy()
        .await?
        .call("List", &())
        .await
        .map_err(dbus::failed)?;
    Ok(listed.into_iter().map(Extension::from).collect())
}

#[derive(Deserialize)]
pub struct ExtensionTarget {
    pub id: String,
}

pub async fn request(method: &str, ExtensionTarget { id }: ExtensionTarget) -> Result<(), String> {
    proxy()
        .await?
        .call::<_, _, ()>(method, &(id,))
        .await
        .map_err(dbus::failed)
}

#[derive(Deserialize)]
pub struct ExtensionSettingChange {
    id: String,
    key: String,
    value: ExtensionSettingValue,
}

pub async fn set(
    ExtensionSettingChange { id, key, value }: ExtensionSettingChange,
) -> Result<(), String> {
    proxy()
        .await?
        .call::<_, _, ()>("SetSetting", &(id, key, Variant::from(value)))
        .await
        .map_err(dbus::failed)
}

#[derive(Deserialize, specta::Type)]
pub struct ExtensionShortcutChange {
    id: String,
    key: String,
    accelerators: Option<Vec<String>>,
}

pub async fn set_shortcut(
    ExtensionShortcutChange {
        id,
        key,
        accelerators,
    }: ExtensionShortcutChange,
) -> Result<(), String> {
    let proxy = proxy().await?;
    match accelerators {
        Some(accelerators) => {
            proxy
                .call::<_, _, ()>("SetShortcut", &(id, key, accelerators))
                .await
        }
        None => proxy.call::<_, _, ()>("ResetShortcut", &(id, key)).await,
    }
    .map_err(dbus::failed)
}

pub async fn page(ExtensionTarget { id }: ExtensionTarget) -> Result<Vec<PageSection>, String> {
    let json: String = proxy()
        .await?
        .call("Page", &(id,))
        .await
        .map_err(dbus::failed)?;
    page::parse(&json)
}

#[derive(Deserialize)]
pub struct ExtensionAct {
    id: String,
    control: String,
    value: ExtensionSettingValue,
}

pub async fn act(ExtensionAct { id, control, value }: ExtensionAct) -> Result<(), String> {
    proxy()
        .await?
        .call::<_, _, ()>("Act", &(id, control, Variant::from(value)))
        .await
        .map_err(dbus::failed)
}

pub fn can_add() -> bool {
    packager().is_ok()
}
