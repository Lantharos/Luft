use adler::{App, Builder, Topic, command, commands, topics};
use futures_util::StreamExt;
use luft_policy::Policy;
use settings_lib::datetime::{self, Clock, Zone};

use super::super::{following, outside, unless_managed};

/// Where the computer is and who sets its clock, unless nothing does.
static CLOCK: Topic<Option<Clock>> = Topic::new("clock");
/// Every time zone there is.
static ZONES: Topic<Option<Vec<Zone>>> = Topic::new("time-zones");
/// The language chosen for the next time the person signs in.
static CHOSEN_LANGUAGE: Topic<str> = Topic::new("chosen-language");

pub async fn follow(app: &App) {
    tokio::join!(
        async { app.send(&ZONES, &datetime::zones().await.ok()) },
        following(app, &CLOCK, async {
            let mut changes = datetime::changes().await?;
            app.send(&CLOCK, &Some(datetime::read().await?));
            while changes.next().await.is_some() {
                if let Ok(clock) = datetime::read().await {
                    app.send(&CLOCK, &Some(clock));
                }
            }
            Ok(())
        }),
    );
}

#[command]
async fn set_language(app: App, language: String) -> Result<(), String> {
    unless_managed(Policy::load().region.language.is_some())?;
    settings_lib::set_language(&language).await?;
    app.send(&CHOSEN_LANGUAGE, &language);
    Ok(())
}

#[command]
async fn set_time_zone(zone: String) -> Result<(), String> {
    unless_managed(Policy::load().region.time_zone.is_some())?;
    datetime::set_timezone(&zone).await
}

/// Sets the clock to the web’s.
#[command]
async fn set_time_automatically(automatic: bool) -> Result<(), String> {
    datetime::set_automatic(automatic).await
}

/// Sets the clock to milliseconds since 1970.
#[command]
async fn set_time(time: f64) -> Result<(), String> {
    datetime::set_time((time * 1000.0) as i64).await
}

pub fn language(app: Builder) -> Builder {
    app.commands(outside(commands![
        set_language,
        set_time_zone,
        set_time_automatically,
        set_time,
    ]))
    .topics(topics![CLOCK, ZONES, CHOSEN_LANGUAGE])
}
