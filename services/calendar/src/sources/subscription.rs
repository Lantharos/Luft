use std::collections::BTreeMap;

use anyhow::{Result, bail};
use url::Url;

use super::http::{Auth, send};
use crate::bus::Error;
use crate::ics::Component;
use crate::store::{Object, Objects};

/// What a subscribed calendar holds, and what it calls itself.
pub struct Fetched {
    pub title: Option<String>,
    pub color: Option<String>,
    pub objects: Objects,
}

/// The `https://` address of a subscription, also for `webcal://` links.
pub fn address(typed: &str) -> Result<Url> {
    let typed = typed.trim();
    let typed = match typed.split_once("://") {
        Some(("webcal" | "webcals", rest)) => format!("https://{rest}"),
        Some(_) => typed.to_owned(),
        None => format!("https://{typed}"),
    };
    let url =
        Url::parse(&typed).map_err(|_| Error::NotCalendar("That isn't an address.".to_owned()))?;
    if url.scheme() != "https"
        && !(url.scheme() == "http"
            && url
                .host_str()
                .is_some_and(|host| host == "localhost" || host == "127.0.0.1"))
    {
        bail!(Error::Unprotected(
            "Calendars can only be read from addresses that start with https://.".to_owned()
        ));
    }
    Ok(url)
}

/// Splits a calendar file into one object an event, its moved occurrences
/// alongside it.
pub fn split(calendar: &Component) -> Vec<Object> {
    let mut by_uid: BTreeMap<String, Component> = BTreeMap::new();
    for (index, event) in calendar.events().enumerate() {
        let uid = event
            .get("UID")
            .map_or_else(|| format!("event-{index}"), |uid| uid.value.clone());
        by_uid
            .entry(uid)
            .or_insert_with(|| {
                let mut own = Component::new("VCALENDAR");
                own.properties = calendar
                    .all("VERSION")
                    .chain(calendar.all("PRODID"))
                    .cloned()
                    .collect();
                own
            })
            .children
            .push(event.clone());
    }
    by_uid
        .into_iter()
        .map(|(uid, own)| Object::ics(uid, None, &own))
        .collect()
}

/// Reads the calendar at `url`, or returns `None` when it hasn't changed since it was read with `tag`.
pub fn fetch(url: &Url, tag: Option<&str>) -> Result<Option<Fetched>> {
    let headers: Vec<(&str, &str)> = tag.map(|tag| ("If-None-Match", tag)).into_iter().collect();
    let answer = send("GET", url, &Auth::None, &headers, None)?;
    let not_calendar = || Error::NotCalendar("That address doesn't lead to a calendar.".to_owned());
    match answer.status {
        304 => return Ok(None),
        401 => bail!(Error::Refused(
            "The server doesn't allow reading the calendar.".to_owned()
        )),
        404 | 410 => bail!(not_calendar()),
        _ => {}
    }
    let answer = answer.successful("reading the calendar")?;
    let Some(calendar) = Component::parse_all(&answer.body)
        .into_iter()
        .find(|component| component.name == "VCALENDAR")
    else {
        bail!(not_calendar());
    };
    Ok(Some(Fetched {
        title: calendar.text("X-WR-CALNAME"),
        color: calendar.text("X-APPLE-CALENDAR-COLOR"),
        objects: Objects {
            tag: answer.etag,
            objects: split(&calendar),
        },
    }))
}
