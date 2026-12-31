mod battery;
mod history;
mod keyboard;
mod limit;
mod profiles;
mod properties;

use luft_app::Empty;
use luft_app::dbus::{self, failed};
use serde::{Deserialize, Serialize};
use zbus::message::Type;
use zbus::{MatchRule, MessageStream};

const UPOWER_NAMESPACE: &str = "/org/freedesktop/UPower";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PowerState {
    battery: Option<battery::Battery>,
    devices: Vec<battery::PowerDevice>,
    keyboard: Option<keyboard::Keyboard>,
    profiles: Option<profiles::Profiles>,
}

#[derive(Deserialize)]
pub struct PowerProfile {
    profile: String,
}

#[derive(Deserialize)]
pub struct ChargeLimitChange {
    enabled: bool,
}

#[derive(Deserialize)]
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
