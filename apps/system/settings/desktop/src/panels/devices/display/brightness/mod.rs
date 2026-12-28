mod availability;

use std::collections::BTreeMap;
use std::sync::Once;

use futures_util::StreamExt;
use luft_app::{Events, dbus};
use sabine::AppEvent;
use serde::{Deserialize, Serialize};
use specta::Type;
use zbus::Proxy;

use availability::ExternalBrightness;

const NAME: &str = "com.lantharos.Roof.Brightness";
const PATH: &str = "/com/lantharos/Roof/Brightness";
const LEVELS: &str = "Levels";
type Readings = (BTreeMap<String, f64>, Vec<String>, Vec<String>);
static WATCH: Once = Once::new();

pub const BRIGHTNESS_CHANGED: AppEvent<Brightness> = AppEvent::new("display.brightness");

#[derive(Serialize, Clone, Type)]
#[serde(tag = "state", rename_all = "kebab-case")]
pub enum BrightnessControl {
    Ready { level: f64 },
    Unresponsive,
    Unsupported,
}

#[derive(Serialize, Type)]
pub struct Brightness {
    displays: BTreeMap<String, BrightnessControl>,
    external: ExternalBrightness,
}

#[derive(Deserialize, Type)]
pub struct BrightnessChange {
    connector: String,
    level: f64,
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

pub async fn current(events: Events) -> Result<Brightness, String> {
    let proxy = proxy().await?;
    let external = availability::availability();
    WATCH.call_once(|| {
        luft_app::spawn(watch(
            proxy.clone(),
            move |brightness| {
                events.emit(BRIGHTNESS_CHANGED, brightness);
            },
            external,
        ));
    });
    proxy
        .get_property(LEVELS)
        .await
        .map(|readings| snapshot(readings, external))
        .map_err(|error| error.to_string())
}

pub async fn set(BrightnessChange { connector, level }: BrightnessChange) -> Result<(), String> {
    proxy()
        .await?
        .call("SetLevel", &(connector, level))
        .await
        .map_err(|error| error.to_string())
}
