use adler::{App, Builder, Topic, command, commands, topics};
use futures_util::StreamExt;
use settings_lib::power::{self, PowerState};

use super::super::{following, outside};

/// The batteries and how the computer uses power.
static POWER: Topic<Option<PowerState>> = Topic::new("power");
/// How full the battery was over the last day.
static CHARGE_HISTORY: Topic<Option<Vec<f64>>> = Topic::new("charge-history");

pub async fn follow(app: &App) {
    following(app, &POWER, async {
        let mut changes = power::changes().await?;
        app.send(&POWER, &Some(power::read().await?));
        while let Some(signal) = changes.next().await {
            if signal.is_ok()
                && let Ok(current) = power::read().await
            {
                app.send(&POWER, &Some(current));
            }
        }
        Ok(())
    })
    .await;
}

pub async fn history(app: &App) {
    app.send(&CHARGE_HISTORY, &power::charge_history().await.ok());
}

#[command]
async fn set_power_profile(profile: String) -> Result<(), String> {
    power::set_profile(&profile).await
}

/// Has the battery stop charging before it’s full.
#[command]
async fn set_charge_limit(enabled: bool) -> Result<(), String> {
    power::set_charge_limit(enabled).await
}

#[command]
async fn set_keyboard_brightness(keyboard: String, level: i32) -> Result<(), String> {
    power::set_keyboard(&keyboard, level).await
}

pub fn power(app: Builder) -> Builder {
    app.commands(outside(commands![
        set_power_profile,
        set_charge_limit,
        set_keyboard_brightness,
    ]))
    .topics(topics![POWER, CHARGE_HISTORY])
}
