use super::decode;
use crate::Sender;
use futures_util::StreamExt;
use luft_app::Empty;
use serde::Deserialize;
use serde_json::Value;
use settings_lib::{brightness, datetime, power};

pub async fn observe_power(out: &Sender, history: bool) -> Result<(), String> {
    let mut changes = power::changes().await?;
    out.send("settings.power", &power::read().await?);
    if history {
        out.send(
            "settings.history",
            &power::charge_history(Empty {}).await.ok(),
        );
    }
    while let Some(signal) = changes.next().await {
        if signal.is_ok()
            && let Ok(current) = power::read().await
        {
            out.send("settings.power", &current);
        }
    }
    Ok(())
}

pub async fn observe_clock(out: &Sender) -> Result<(), String> {
    let mut changes = datetime::changes().await?;
    out.send("settings.clock", &datetime::read().await?);
    out.send("settings.zones", &datetime::zones(Empty {}).await.ok());
    while changes.next().await.is_some() {
        if let Ok(clock) = datetime::read().await {
            out.send("settings.clock", &clock);
        }
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Power {
    Profile(power::PowerProfile),
    Limit(power::ChargeLimitChange),
    Backlight(power::KeyboardBrightness),
}

pub async fn energy(command: Value) -> Result<Value, String> {
    match decode(command)? {
        Power::Profile(data) => power::set_profile(data).await?,
        Power::Limit(data) => power::set_charge_limit(data).await?,
        Power::Backlight(data) => power::set_keyboard(data).await?,
    }
    Ok(Value::Null)
}

pub async fn display(command: Value) -> Result<Value, String> {
    #[derive(Deserialize)]
    #[serde(tag = "op", content = "data", rename_all = "camelCase")]
    enum Display {
        Brightness(brightness::BrightnessChange),
    }
    let Display::Brightness(change) = decode(command)?;
    brightness::set(change).await?;
    Ok(Value::Null)
}

pub async fn clock(command: Value) -> Result<Value, String> {
    #[derive(Deserialize)]
    #[serde(tag = "op", content = "data", rename_all = "camelCase")]
    enum Clock {
        Timezone(datetime::Timezone),
        Time(datetime::Time),
        Automatic(datetime::Automatic),
    }
    match decode(command)? {
        Clock::Timezone(data) if luft_policy::Policy::load().region.time_zone.is_none() => {
            datetime::set_timezone(data).await?
        }
        Clock::Timezone(_) => return Err(String::new()),
        Clock::Time(data) => datetime::set_time(data).await?,
        Clock::Automatic(data) => datetime::set_automatic(data).await?,
    }
    Ok(Value::Null)
}
