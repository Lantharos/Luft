mod battery;
mod history;
mod keyboard;
mod limit;
mod profiles;
mod properties;

use futures_util::StreamExt;
use luft_app::dbus::{self, failed};
use luft_app::{Commands, Empty, Events};
use sabine::{AppEvent, SabineWindow};
use serde::{Deserialize, Serialize};
use tokio::sync::OnceCell;
use zbus::message::Type;
use zbus::{MatchRule, MessageStream};

const POWER_CHANGED: AppEvent<PowerState> = AppEvent::new("power.changed");

const UPOWER_NAMESPACE: &str = "/org/freedesktop/UPower";

static WATCH: OnceCell<()> = OnceCell::const_new();

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct PowerState {
    battery: Option<battery::Battery>,
    devices: Vec<battery::PowerDevice>,
    keyboard: Option<keyboard::Keyboard>,
    profiles: Option<profiles::Profiles>,
}

#[derive(Deserialize, specta::Type)]
pub struct PowerProfile {
    profile: String,
}

#[derive(Deserialize, specta::Type)]
pub struct ChargeLimitChange {
    enabled: bool,
}

#[derive(Deserialize, specta::Type)]
pub struct KeyboardBrightness {
    id: String,
    level: i32,
}

pub async fn has_battery() -> bool {
    match dbus::system().await {
        Ok(connection) => battery::present(connection).await,
        Err(_) => false,
    }
}

pub async fn read() -> Result<PowerState, String> {
    let connection = dbus::system().await?;
    let (battery, devices) = battery::read(connection).await.unwrap_or_default();
    Ok(PowerState {
        battery,
        devices,
        keyboard: keyboard::read(connection).await.ok().flatten(),
        profiles: profiles::read(connection).await.ok(),
    })
}

pub async fn changes() -> Result<MessageStream, String> {
    let rule = MatchRule::builder()
        .msg_type(Type::Signal)
        .path_namespace(UPOWER_NAMESPACE)
        .build()
        .map_err(failed)?;
    MessageStream::for_match_rule(rule, dbus::system().await?, None)
        .await
        .map_err(failed)
}

async fn watch(events: Events) -> Result<(), String> {
    let mut signals = changes().await?;
    luft_app::spawn(async move {
        while let Some(signal) = signals.next().await {
            if signal.is_ok()
                && let Ok(state) = read().await
            {
                events.emit(POWER_CHANGED, state);
            }
        }
    });
    Ok(())
}

async fn state(events: Events, Empty {}: Empty) -> Result<PowerState, String> {
    WATCH.get_or_try_init(|| watch(events)).await?;
    read().await
}

pub async fn charge_history(Empty {}: Empty) -> Result<Vec<f64>, String> {
    history::charge(dbus::system().await?).await
}

pub async fn set_profile(PowerProfile { profile }: PowerProfile) -> Result<(), String> {
    profiles::set(dbus::system().await?, &profile).await
}

pub async fn set_charge_limit(
    ChargeLimitChange { enabled }: ChargeLimitChange,
) -> Result<(), String> {
    limit::set(dbus::system().await?, enabled).await
}

pub async fn set_keyboard(
    KeyboardBrightness { id, level }: KeyboardBrightness,
) -> Result<(), String> {
    keyboard::set(dbus::system().await?, &id, level).await
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&POWER_CHANGED)
        .with_async("power_state", events, state)
        .command_async("power_charge_history", charge_history)
        .command_async("power_set_profile", set_profile)
        .command_async("power_set_charge_limit", set_charge_limit)
        .command_async("power_set_keyboard", set_keyboard)
}
