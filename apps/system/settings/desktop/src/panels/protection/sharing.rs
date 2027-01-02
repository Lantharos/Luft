use futures_util::StreamExt;
use luft_app::apps::App;
use luft_app::dbus::service::{Map, absent, get};
use luft_app::dbus::{self, explain};
use serde::{Deserialize, Serialize};
use zbus::Proxy;

use crate::parse::parse;

const SERVICE: &str = "com.lantharos.Roof";
const PATH: &str = "/com/lantharos/Roof/Sharing";
const INTERFACE: &str = "com.lantharos.Roof.Sharing";

#[derive(Deserialize, Serialize, specta::Type)]
#[serde(rename_all = "kebab-case")]
enum SharedKind {
    Screen,
    Control,
    Input,
    WindowsPrivate,
    WindowsSee,
    WindowsUse,
    WindowsRecord,
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Shared {
    id: String,
    app: Option<App>,
    program: Option<String>,
    kind: SharedKind,
    since: i64,
    remembered: bool,
    active: bool,
}

fn shared(grant: &Map) -> Option<Shared> {
    let app: String = get(grant, "app").unwrap_or_default();
    Some(Shared {
        id: get(grant, "id")?,
        program: app.starts_with('/').then(|| app.clone()),
        app: (!app.contains('/'))
            .then(|| App::by_id(&format!("{app}.desktop")))
            .flatten(),
        kind: parse(get(grant, "kind")?)?,
        since: get(grant, "since").unwrap_or(0),
        remembered: get(grant, "remembered").unwrap_or(false),
        active: get(grant, "active").unwrap_or(false),
    })
}

async fn proxy() -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::session().await?, SERVICE, PATH, INTERFACE)
        .await
        .map_err(|error| explain(&error))
}

async fn read() -> Result<Vec<Shared>, String> {
    match proxy().await?.call::<_, _, Vec<Map>>("List", &()).await {
        Ok(grants) => Ok(grants.iter().filter_map(shared).collect()),
        Err(error) if absent(&error) => Ok(Vec::new()),
        Err(error) => Err(explain(&error)),
    }
}

/// Says whether agents may use the computer, and again each time that changes.
pub async fn observe_tandem(publish: impl Fn(bool)) -> Result<(), String> {
    let mut changes = tandem()
        .await?
        .receive_signal("EnabledChanged")
        .await
        .map_err(|error| explain(&error))?;
    publish(enabled().await?);
    while let Some(message) = changes.next().await {
        if let Ok(value) = message.body().deserialize::<bool>() {
            publish(value);
        }
    }
    Ok(())
}

/// Says what sees the screen or uses the computer, and again each time that changes.
pub async fn observe(publish: impl Fn(Vec<Shared>)) -> Result<(), String> {
    let mut changes = proxy()
        .await?
        .receive_signal("Changed")
        .await
        .map_err(|error| explain(&error))?;
    publish(read().await?);
    while changes.next().await.is_some() {
        if let Ok(shared) = read().await {
            publish(shared);
        }
    }
    Ok(())
}

pub async fn revoke(id: &str) -> Result<(), String> {
    proxy()
        .await?
        .call::<_, _, ()>("Revoke", &(id,))
        .await
        .map_err(|error| explain(&error))
}

async fn tandem() -> Result<Proxy<'static>, String> {
    Proxy::new(
        dbus::session().await?,
        "com.lantharos.Roof.Tandem",
        "/com/lantharos/Roof/Tandem",
        "com.lantharos.Roof.Tandem",
    )
    .await
    .map_err(|error| explain(&error))
}

async fn enabled() -> Result<bool, String> {
    tandem()
        .await?
        .call("Enabled", &())
        .await
        .map_err(|error| explain(&error))
}

pub async fn set_tandem(enabled: bool) -> Result<(), String> {
    tandem()
        .await?
        .call("SetEnabled", &(enabled,))
        .await
        .map_err(|error| explain(&error))
}
