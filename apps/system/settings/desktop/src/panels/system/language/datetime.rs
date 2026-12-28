use std::collections::HashMap;
use std::fs;
use std::sync::Once;

use futures_util::StreamExt;
use luft_app::dbus::{self, failed};
use luft_app::{Commands, Empty, Events};
use sabine::{AppEvent, SabineWindow};
use serde::{Deserialize, Serialize};
use specta::Type;
use zbus::{DynamicType, Proxy};

const CLOCK_CHANGED: AppEvent<Clock> = AppEvent::new("datetime.changed");

const TIMEDATED: &str = "org.freedesktop.timedate1";
const TIMEDATED_PATH: &str = "/org/freedesktop/timedate1";
const PROPERTIES: &str = "org.freedesktop.DBus.Properties";
const ZONE_TABLE: &str = "/usr/share/zoneinfo/zone.tab";
const UTC: &str = "UTC";

static WATCH: Once = Once::new();

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Clock {
    timezone: String,
    automatic: bool,
    can_automatic: bool,
}

#[derive(Serialize, Type)]
pub struct Zone {
    id: String,
    country: Option<String>,
}

#[derive(Deserialize, Type)]
pub struct Timezone {
    timezone: String,
}

#[derive(Deserialize, Type)]
pub struct Automatic {
    enabled: bool,
}

#[derive(Deserialize, Type)]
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

fn watch(events: Events) {
    luft_app::spawn(async move {
        let Ok(mut changes) = changes().await else {
            return;
        };
        while changes.next().await.is_some() {
            if let Ok(clock) = read().await {
                events.emit(CLOCK_CHANGED, clock);
            }
        }
    });
}

async fn clock(events: Events, Empty {}: Empty) -> Result<Clock, String> {
    WATCH.call_once(|| watch(events));
    read().await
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

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&CLOCK_CHANGED)
        .with_async("datetime_clock", events, clock)
        .command_async("datetime_zones", zones)
        .command_async("datetime_set_timezone", set_timezone)
        .command_async("datetime_set_automatic", set_automatic)
        .command_async("datetime_set_time", set_time)
}
