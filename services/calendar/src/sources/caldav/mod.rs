mod discover;
mod xml;

use std::collections::HashMap;

use anyhow::{Context, Result, bail};
use chrono::{DateTime, Utc};
use url::Url;

pub use discover::{calendars, writable};

use super::http::{Auth, send};
use crate::bus::Error;
use crate::store::{Data, Object, Objects};

const BATCH: usize = 100;
const XML: (&str, &str) = ("Content-Type", "application/xml; charset=utf-8");

fn tag(collection: &Url, auth: &Auth) -> Result<Option<String>> {
    let answer = send(
        "PROPFIND",
        collection,
        auth,
        &[("Depth", "0"), XML],
        Some(&xml::propfind("<cs:getctag/><d:sync-token/>")),
    )?;
    let answer = answer.successful("reading the calendar")?;
    Ok(xml::multistatus(&answer.body)?
        .into_iter()
        .next()
        .and_then(|found| found.tag))
}

/// Brings `cached` up to date with the events from `since` on in the calendar
/// at `collection`, or returns `None` when nothing changed there.
pub fn sync(
    collection: &Url,
    auth: &Auth,
    cached: &Objects,
    since: DateTime<Utc>,
) -> Result<Option<Objects>> {
    let tag = tag(collection, auth)?;
    if tag.is_some() && tag == cached.tag {
        return Ok(None);
    }
    let query = xml::events_since(&since.format("%Y%m%dT%H%M%SZ").to_string());
    let listed = send(
        "REPORT",
        collection,
        auth,
        &[("Depth", "1"), XML],
        Some(&query),
    )?
    .successful("listing events")?;
    let known: HashMap<&str, &Object> = cached
        .objects
        .iter()
        .map(|object| (object.href.as_str(), object))
        .collect();
    let mut kept = Vec::new();
    let mut wanted = Vec::new();
    for found in xml::multistatus(&listed.body)?
        .into_iter()
        .filter(|found| found.href.ends_with(".ics") || found.etag.is_some())
    {
        let href = collection.join(&found.href)?.path().to_owned();
        match known.get(href.as_str()) {
            Some(object) if object.etag.is_some() && object.etag == found.etag => {
                kept.push((*object).clone())
            }
            _ => wanted.push(href),
        }
    }
    for batch in wanted.chunks(BATCH) {
        kept.extend(read_all(collection, auth, batch)?);
    }
    Ok(Some(Objects { tag, objects: kept }))
}

fn read_all(collection: &Url, auth: &Auth, hrefs: &[String]) -> Result<Vec<Object>> {
    let answer = send(
        "REPORT",
        collection,
        auth,
        &[("Depth", "1"), XML],
        Some(&xml::multiget(hrefs)),
    )?
    .successful("reading events")?;
    let mut objects = Vec::new();
    for found in xml::multistatus(&answer.body)? {
        if let Some(text) = found.data {
            let href = collection.join(&found.href)?.path().to_owned();
            objects.push(Object::new(href, found.etag, Data::Ics { text }));
        }
    }
    Ok(objects)
}

/// One event's file as the server has it now, or none when it's gone.
pub fn read(collection: &Url, auth: &Auth, href: &str) -> Result<Option<Object>> {
    Ok(read_all(collection, auth, &[href.to_owned()])?.pop())
}

const FILE: (&str, &str) = ("Content-Type", "text/calendar; charset=utf-8");

/// Adds an event's file under a name of its own, and returns where it is.
pub fn add(collection: &Url, auth: &Auth, uid: &str, text: &str) -> Result<String> {
    let url = collection.join(&format!("{uid}.ics"))?;
    let answer = send("PUT", &url, auth, &[FILE], Some(text))?;
    if answer.status == 409 {
        bail!(Error::Gone("That calendar isn't there anymore.".to_owned()));
    }
    answer.successful("saving the event")?;
    Ok(url.path().to_owned())
}

fn unless_changed(etag: Option<&str>) -> Option<(&str, &str)> {
    etag.map(|etag| ("If-Match", etag))
}

/// Replaces an event's file, unless it isn't the one with `etag` anymore.
pub fn replace(
    collection: &Url,
    auth: &Auth,
    href: &str,
    etag: Option<&str>,
    text: &str,
) -> Result<()> {
    let headers: Vec<_> = [FILE].into_iter().chain(unless_changed(etag)).collect();
    send("PUT", &collection.join(href)?, auth, &headers, Some(text))?
        .successful("saving the event")?;
    Ok(())
}

pub fn delete(collection: &Url, auth: &Auth, href: &str, etag: Option<&str>) -> Result<()> {
    let headers: Vec<_> = unless_changed(etag).into_iter().collect();
    let answer = send("DELETE", &collection.join(href)?, auth, &headers, None)?;
    if !matches!(answer.status, 404 | 410) {
        answer.successful("removing the event")?;
    }
    Ok(())
}

/// Moves an event's file to another of the account's calendars, guests and
/// all, and returns where it is there. Google and some others can't.
pub fn relocate(
    collection: &Url,
    auth: &Auth,
    href: &str,
    etag: Option<&str>,
    to: &Url,
) -> Result<String> {
    let from = collection.join(href)?;
    let name = from
        .path_segments()
        .and_then(|mut segments| segments.next_back())
        .context("An event's address has no name")?;
    let target = to.join(name)?;
    let mut headers = vec![("Destination", target.as_str()), ("Overwrite", "F")];
    headers.extend(unless_changed(etag));
    let answer = send("MOVE", &from, auth, &headers, None)?;
    if matches!(answer.status, 400 | 403 | 405 | 501 | 502) {
        bail!(Error::Unmovable(
            "The server can't move an event with guests.".to_owned()
        ));
    }
    answer.successful("moving the event")?;
    Ok(target.path().to_owned())
}
