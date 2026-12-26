use futures_util::{Stream, StreamExt};
use luft_dbus::{error, objects, session};
use serde::Serialize;
use serde::de::DeserializeOwned;
use zbus::proxy::{Builder, CacheProperties};
use zbus::{DynamicType, Proxy, Type};

use crate::types::{Calendar, CalendarChange, Problem};

pub const NAME: &str = "com.lantharos.Calendar1";
pub const PATH: &str = "/com/lantharos/Calendar1";

fn named(error: &zbus::Error) -> Problem {
    match error::kind(error).as_deref() {
        Some("Offline") => Problem::Offline,
        Some("Unavailable") => Problem::Unavailable,
        Some("SignIn") => Problem::SignIn,
        Some("Refused") => Problem::Refused,
        Some("Gone") => Problem::Gone,
        Some("NotCalendar") => Problem::NotCalendar,
        Some("Unprotected") => Problem::Unprotected,
        _ => Problem::Failed,
    }
}

/// The problem's name, for apps to say in the person's language.
impl From<Problem> for String {
    fn from(problem: Problem) -> Self {
        serde_json::to_string(&problem)
            .expect("problems always serialize")
            .trim_matches('"')
            .to_owned()
    }
}

async fn proxy() -> Result<Proxy<'static>, Problem> {
    Builder::new(session().await.map_err(|_| Problem::Failed)?)
        .destination(NAME)
        .path(PATH)
        .interface(NAME)
        .cache_properties(CacheProperties::No)
        .build()
        .await
        .map_err(|error| named(&error))
}

async fn call<B, R>(method: &str, body: &B) -> Result<R, Problem>
where
    B: Serialize + DynamicType,
    R: DeserializeOwned + Type,
{
    proxy()
        .await?
        .call(method, body)
        .await
        .map_err(|error| named(&error))
}

pub async fn calendars() -> Result<Vec<Calendar>, Problem> {
    let text: String = call("Calendars", &()).await?;
    serde_json::from_str(&text).map_err(|_| Problem::Failed)
}

pub async fn change_calendar(calendar: &str, change: &CalendarChange) -> Result<(), Problem> {
    let change = serde_json::to_string(change).expect("changes always serialize");
    call("ChangeCalendar", &(calendar, change)).await
}

/// Adds a calendar kept on this computer and returns its id.
pub async fn create_calendar(title: &str, color: &str) -> Result<String, Problem> {
    call("CreateCalendar", &(title, color)).await
}

/// Subscribes to the calendar at `url`, an `https://` or `webcal://`
/// address of an `.ics` file, and returns the new calendar's id.
pub async fn subscribe(url: &str, title: &str) -> Result<String, Problem> {
    call("Subscribe", &(url, title)).await
}

pub async fn remove_calendar(calendar: &str) -> Result<(), Problem> {
    call("RemoveCalendar", &(calendar,)).await
}

pub async fn refresh() -> Result<(), Problem> {
    call("Refresh", &()).await
}

/// Yields whenever calendars or their events change. Ends when the session
/// bus goes.
pub async fn changes() -> Result<impl Stream<Item = ()>, String> {
    let messages = objects::signals(session().await?, NAME, PATH).await?;
    Ok(messages.filter_map(|message| async move {
        let message = message.ok()?;
        (message.header().member()?.as_str() == "Changed").then_some(())
    }))
}
