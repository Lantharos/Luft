use std::pin::pin;

use adler::{App, Builder, Topic, command, commands, topics};
use futures_util::StreamExt;
use luft_calendar::client;
use luft_calendar::types::{Calendar, CalendarChange};

use super::super::super::{following, outside};

/// The calendars on this computer, unless nothing keeps them.
static CALENDARS: Topic<Option<Vec<Calendar>>> = Topic::new("calendars");

pub async fn follow(app: &App) {
    following(app, &CALENDARS, async {
        let mut changes = pin!(client::changes().await?);
        loop {
            app.send(&CALENDARS, &client::calendars().await.ok());
            if changes.next().await.is_none() {
                return Ok(());
            }
        }
    })
    .await;
}

#[command]
async fn change_calendar(id: String, change: CalendarChange) -> Result<(), String> {
    Ok(client::change_calendar(&id, &change).await?)
}

/// Adds a calendar that’s kept on this computer.
#[command]
async fn create_calendar(title: String, color: String) -> Result<(), String> {
    client::create_calendar(&title, &color).await?;
    Ok(())
}

/// Adds a calendar from the web.
#[command]
async fn subscribe_calendar(title: String, url: String) -> Result<(), String> {
    client::subscribe(&url, &title).await?;
    Ok(())
}

#[command]
async fn remove_calendar(id: String) -> Result<(), String> {
    Ok(client::remove_calendar(&id).await?)
}

pub fn calendars(app: Builder) -> Builder {
    app.commands(outside(commands![
        change_calendar,
        create_calendar,
        subscribe_calendar,
        remove_calendar,
    ]))
    .topics(topics![CALENDARS])
}
