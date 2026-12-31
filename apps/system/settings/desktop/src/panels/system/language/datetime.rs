use std::collections::HashMap;
use std::fs;

use luft_app::Empty;
use luft_app::dbus::{self, failed};
use serde::{Deserialize, Serialize};
use zbus::{DynamicType, Proxy};

const TIMEDATED: &str = "org.freedesktop.timedate1";
const TIMEDATED_PATH: &str = "/org/freedesktop/timedate1";
const PROPERTIES: &str = "org.freedesktop.DBus.Properties";
const ZONE_TABLE: &str = "/usr/share/zoneinfo/zone.tab";
const UTC: &str = "UTC";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Clock {
    timezone: String,
    automatic: bool,
    can_automatic: bool,
}

#[derive(Serialize)]
pub struct Zone {
    id: String,
    country: Option<String>,
}

#[derive(Deserialize)]
pub struct Timezone {
    timezone: String,
}

#[derive(Deserialize)]
pub struct Automatic {
    enabled: bool,
}

#[derive(Deserialize)]
pub struct Time {
    usec: i64,
}

async fn proxy(interface: &'static str) -> Result<Proxy<'static>, String> {
    Proxy::new(dbus::system().await?, TIMEDATED, TIMEDATED_PATH, interface)
        .await
        .map_err(failed)
}

pub async fn read() -> Result<Clock, String> {
    let timedated = proxy(TIMEDATED).await?;
    Ok(Clock {
        timezone: timedated.get_property("Timezone").await.map_err(failed)?,
        automatic: timedated.get_property("NTP").await.map_err(failed)?,
        can_automatic: timedated.get_property("CanNTP").await.map_err(failed)?,
    })
}

pub async fn changes() -> Result<zbus::proxy::SignalStream<'static>, String> {
    proxy(PROPERTIES)
        .await?
        .receive_signal("PropertiesChanged")
        .await
        .map_err(failed)
}

fn countries() -> HashMap<String, String> {
    fs::read_to_string(ZONE_TABLE)
        .unwrap_or_default()
        .lines()
        .filter(|line| !line.starts_with('#'))
        .filter_map(|line| {
            let mut columns = line.split('\t');
            let country = columns.next()?;
            let zone = columns.nth(1)?;
            Some((zone.to_owned(), country.to_owned()))
        })
        .collect()
}

pub async fn zones(Empty {}: Empty) -> Result<Vec<Zone>, String> {
    let listed: Vec<String> = proxy(TIMEDATED)
        .await?
        .call("ListTimezones", &())
        .await
        .map_err(failed)?;
    let countries = countries();
    Ok(listed
        .into_iter()
        .filter_map(|id| match countries.get(&id) {
            Some(country) => Some(Zone {
                country: Some(country.clone()),
                id,
            }),
            None => (id == UTC).then_some(Zone { id, country: None }),
        })
        .collect())
}

async fn call(method: &str, body: &(impl Serialize + DynamicType)) -> Result<(), String> {
    proxy(TIMEDATED)
        .await?
        .call_method(method, body)
        .await
        .map(|_| ())
        .map_err(failed)
}

pub async fn set_timezone(Timezone { timezone }: Timezone) -> Result<(), String> {
    call("SetTimezone", &(timezone, true)).await
}

pub async fn set_automatic(Automatic { enabled }: Automatic) -> Result<(), String> {
    call("SetNTP", &(enabled, true)).await
}

pub async fn set_time(Time { usec }: Time) -> Result<(), String> {
    call("SetTime", &(usec, false, true)).await
}
