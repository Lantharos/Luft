mod formats;
mod keyboards;
mod language;
mod zones;

use std::time::Duration;

use luft_app::dbus::failed;
use luft_app::dbus::service::{Service, get};
use luft_app::{Commands, Empty};
use sabine::SabineWindow;
use serde::{Deserialize, Serialize};
use specta::Type;

const LOCALE: Service = Service {
    name: "org.freedesktop.locale1",
    path: "/org/freedesktop/locale1",
    interface: "org.freedesktop.locale1",
};
const TIME: Service = Service {
    name: "org.freedesktop.timedate1",
    path: "/org/freedesktop/timedate1",
    interface: "org.freedesktop.timedate1",
};
const NETWORK: Service = Service {
    name: "org.freedesktop.NetworkManager",
    path: "/org/freedesktop/NetworkManager",
    interface: "org.freedesktop.NetworkManager",
};
const FULL_CONNECTIVITY: u32 = 4;
const LOCATION: &str = "https://geoip.fedoraproject.org/city";
const LOCATION_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Serialize, Type)]
struct Catalog {
    keyboards: Vec<keyboards::KeyboardLayout>,
    zones: Vec<zones::Zone>,
}

#[derive(Deserialize, Type)]
struct Keyboard {
    layout: String,
    variant: String,
}

#[derive(Deserialize, Type)]
struct TimeZone {
    zone: String,
}

#[derive(Deserialize, Serialize, Type)]
struct Geolocation {
    time_zone: Option<String>,
    country_code: Option<String>,
}

async fn online() -> bool {
    NETWORK
        .read()
        .await
        .ok()
        .flatten()
        .and_then(|properties| get::<u32>(&properties, "Connectivity"))
        == Some(FULL_CONNECTIVITY)
}

async fn locate(Empty {}: Empty) -> Result<Option<Geolocation>, String> {
    if !online().await {
        return Ok(None);
    }
    tokio::task::spawn_blocking(fetch_location)
        .await
        .map_err(failed)?
        .map(Some)
}

fn fetch_location() -> Result<Geolocation, String> {
    let agent = ureq::Agent::config_builder()
        .timeout_global(Some(LOCATION_TIMEOUT))
        .tls_config(luft_tls::ureq(luft_tls::Peer::Anyone))
        .build()
        .new_agent();
    let body = agent
        .get(LOCATION)
        .call()
        .map_err(failed)?
        .body_mut()
        .read_to_string()
        .map_err(failed)?;
    serde_json::from_str(&body).map_err(failed)
}

async fn set_keyboard(Keyboard { layout, variant }: Keyboard) -> Result<(), String> {
    LOCALE
        .change::<_, ()>("SetX11Keyboard", &(layout, "", variant, "", true, true))
        .await
        .map_err(failed)
}

async fn set_zone(TimeZone { zone }: TimeZone) -> Result<(), String> {
    TIME.change::<_, ()>("SetTimezone", &(zone, true))
        .await
        .map_err(failed)
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command("regional_catalog", |Empty {}| {
            Ok(Catalog {
                keyboards: keyboards::all(),
                zones: zones::all(),
            })
        })
        .command_async("regional_locate", locate)
        .command_async("regional_keyboard", set_keyboard)
        .command_async("regional_zone", set_zone)
        .command_async("regional_formats_country", formats::unset_country)
        .command("regional_set_formats", formats::set)
        .command_async("regional_language", language::use_language)
}
