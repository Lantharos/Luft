use futures_util::StreamExt;
use luft_app::Empty;
use luft_app::apps::App;
use luft_app::dbus::service::{Map, absent, get};
use luft_app::dbus::{self, explain};
use serde::{Deserialize, Serialize};
use zbus::Proxy;

use crate::parse::parse;

const SERVICE: &str = "com.lantharos.Roof";
const PATH: &str = "/com/lantharos/Roof/Sharing";
const INTERFACE: &str = "com.lantharos.Roof.Sharing";

#[derive(Deserialize, Serialize)]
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

#[derive(Serialize)]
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

#[derive(Deserialize)]
pub struct SharedTarget {
    id: String,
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

pub async fn read() -> Result<Vec<Shared>, String> {
    match proxy().await?.call::<_, _, Vec<Map>>("List", &()).await {
        Ok(grants) => Ok(grants.iter().filter_map(shared).collect()),
        Err(error) if absent(&error) => Ok(Vec::new()),
        Err(error) => Err(explain(&error)),
    }
}

pub async fn observe_tandem(publish: impl Fn(bool)) {
    let Ok(proxy) = tandem().await else {
        return;
    };
    let Ok(mut changes) = proxy.receive_signal("EnabledChanged").await else {
        return;
    };
    while let Some(message) = changes.next().await {
        if let Ok(value) = message.body().deserialize::<bool>() {
            publish(value);
        }
    }
}

pub async fn observe(publish: impl Fn(Vec<Shared>)) {
    let Ok(proxy) = proxy().await else {
        return;
    };
    let Ok(mut changes) = proxy.receive_signal("Changed").await else {
        return;
    };
    while changes.next().await.is_some() {
        if let Ok(shared) = read().await {
            publish(shared);
        }
    }
}

pub async fn revoke(SharedTarget { id }: SharedTarget) -> Result<(), String> {
    proxy()
        .await?
        .call::<_, _, ()>("Revoke", &(id,))
        .await
        .map_err(|error| explain(&error))
}

#[derive(Deserialize)]
pub struct TandemSwitch {
    enabled: bool,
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

pub async fn enabled(Empty {}: Empty) -> Result<bool, String> {
    tandem()
        .await?
        .call("Enabled", &())
        .await
        .map_err(|error| explain(&error))
}

pub async fn set_enabled(TandemSwitch { enabled }: TandemSwitch) -> Result<(), String> {
    tandem()
        .await?
        .call("SetEnabled", &(enabled,))
        .await
        .map_err(|error| explain(&error))
}
