mod availability;

use std::collections::BTreeMap;

use futures_util::StreamExt;
use luft_app::dbus;
use serde::Serialize;
use zbus::Proxy;

use availability::ExternalBrightness;

const NAME: &str = "com.lantharos.Roof.Brightness";
const PATH: &str = "/com/lantharos/Roof/Brightness";
const LEVELS: &str = "Levels";
type Readings = (BTreeMap<String, f64>, Vec<String>, Vec<String>);

#[derive(Serialize, Clone, specta::Type)]
#[serde(tag = "state", rename_all = "kebab-case")]
pub enum BrightnessControl {
    Ready { level: f64 },
    Unresponsive,
    Unsupported,
}

#[derive(Serialize, specta::Type)]
pub struct Brightness {
    displays: BTreeMap<String, BrightnessControl>,
    external: ExternalBrightness,
}

async fn proxy() -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::session().await?, NAME, PATH, NAME)
        .await
        .map_err(|error| error.to_string())
}

fn snapshot((ready, failed, unsupported): Readings, external: ExternalBrightness) -> Brightness {
    let mut displays = BTreeMap::new();
    for (output, level) in ready {
        displays.insert(output, BrightnessControl::Ready { level });
    }
    for output in failed {
        displays.insert(output, BrightnessControl::Unresponsive);
    }
    for output in unsupported {
        displays.insert(output, BrightnessControl::Unsupported);
    }
    Brightness { displays, external }
}

pub async fn observe(publish: impl Fn(Brightness)) -> Result<(), String> {
    let proxy = proxy().await?;
    watch(proxy, publish, availability::availability()).await;
    Ok(())
}

async fn watch(proxy: Proxy<'static>, publish: impl Fn(Brightness), external: ExternalBrightness) {
    let mut changes = proxy.receive_property_changed::<Readings>(LEVELS).await;
    while let Some(change) = changes.next().await {
        if let Ok(readings) = change.get().await {
            publish(snapshot(readings, external));
        }
    }
}

pub async fn set(connector: &str, level: f64) -> Result<(), String> {
    proxy()
        .await?
        .call("SetLevel", &(connector, level))
        .await
        .map_err(|error| error.to_string())
}
