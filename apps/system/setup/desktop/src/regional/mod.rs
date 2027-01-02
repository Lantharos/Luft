mod formats;
mod keyboards;
mod language;
mod letters;
mod standing;
mod zones;

pub use formats::{set as set_formats, unset_country};
pub use language::{tag, use_language};
pub use letters::letters;
pub use standing::{Standing, standing};

use std::time::Duration;

use luft_app::dbus::failed;
use luft_app::dbus::service::{Service, get};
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
pub struct Catalog {
    keyboards: Vec<keyboards::KeyboardLayout>,
    zones: Vec<zones::Zone>,
}

#[derive(Deserialize)]
struct Geolocation {
    time_zone: Option<String>,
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

/// The time zone the network says this computer is in, when it’s online.
pub async fn locate() -> Result<Option<String>, String> {
    if !online().await {
        return Ok(None);
    }
    tokio::task::spawn_blocking(fetch_location)
        .await
        .map_err(failed)?
        .map(|place| place.time_zone)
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

pub async fn set_keyboard(layout: &str, variant: &str) -> Result<(), String> {
    LOCALE
        .change::<_, ()>("SetX11Keyboard", &(layout, "", variant, "", true, true))
        .await
        .map_err(failed)
}

pub async fn set_zone(zone: &str) -> Result<(), String> {
    TIME.change::<_, ()>("SetTimezone", &(zone, true))
        .await
        .map_err(failed)
}

/// The keyboards and time zones there are, in the person’s language.
pub fn catalog() -> Catalog {
    Catalog {
        keyboards: keyboards::all(),
        zones: zones::all(),
    }
}
