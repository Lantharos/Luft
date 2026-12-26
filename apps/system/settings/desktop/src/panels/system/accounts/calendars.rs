use std::pin::pin;
use std::sync::Once;

use futures_util::StreamExt;
use luft_app::{Commands, Empty, Events};
use luft_calendar::client;
use luft_calendar::types::{Calendar, CalendarChange};
use sabine::{AppEvent, SabineWindow};
use serde::Deserialize;
use specta::Type;

const CHANGED: AppEvent<Vec<Calendar>> = AppEvent::new("calendars.changed");

static WATCH: Once = Once::new();

#[derive(Deserialize, Type)]
struct Changing {
    calendar: String,
    change: CalendarChange,
}

#[derive(Deserialize, Type)]
struct Creating {
    title: String,
    color: String,
}

#[derive(Deserialize, Type)]
struct Subscribing {
    url: String,
    title: String,
}

#[derive(Deserialize, Type)]
struct CalendarId {
    calendar: String,
}

async fn watch(events: Events) {
    let Ok(changes) = client::changes().await else {
        return;
    };
    let mut changes = pin!(changes);
    while changes.next().await.is_some() {
        if let Ok(calendars) = client::calendars().await {
            events.emit(CHANGED, calendars);
        }
    }
}

async fn calendars(events: Events, Empty {}: Empty) -> Result<Vec<Calendar>, String> {
    let calendars = client::calendars().await?;
    WATCH.call_once(|| {
        luft_app::spawn(watch(events));
    });
    Ok(calendars)
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    window
        .bridge_event(&CHANGED)
        .with_async("calendars", events, calendars)
        .command_async(
            "calendars_change",
            |Changing { calendar, change }| async move {
                Ok(client::change_calendar(&calendar, &change).await?)
            },
        )
        .command_async("calendars_create", |Creating { title, color }| async move {
            Ok(client::create_calendar(&title, &color).await?)
        })
        .command_async(
            "calendars_subscribe",
            |Subscribing { url, title }| async move { Ok(client::subscribe(&url, &title).await?) },
        )
        .command_async("calendars_remove", |CalendarId { calendar }| async move {
            Ok(client::remove_calendar(&calendar).await?)
        })
}
