mod discover;
mod xml;

use std::collections::HashMap;

use anyhow::{Result, bail};
use chrono::{DateTime, Utc};
use url::Url;

pub use discover::calendars;

use super::http::{Auth, send};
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
        let hrefs: Vec<&str> = batch.iter().map(String::as_str).collect();
        let answer = send(
            "REPORT",
            collection,
            auth,
            &[("Depth", "1"), XML],
            Some(&xml::multiget(&hrefs)),
        )?
        .successful("reading events")?;
        for found in xml::multistatus(&answer.body)? {
            if let Some(text) = found.data {
                let href = collection.join(&found.href)?.path().to_owned();
                kept.push(Object::new(href, found.etag, Data::Ics { text }));
            }
        }
    }
    Ok(Some(Objects {
        tag,
        until: None,
        objects: kept,
    }))
}

fn file_name(uid: &str) -> String {
    let safe: String = uid
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || "-_.@".contains(character) {
                character
            } else {
                '-'
            }
        })
        .collect();
    format!("{safe}.ics")
}

/// Writes an event's file, as a new one when `href` is none. Returns where
/// it is and its new ETag, when the server says.
pub fn put(
    collection: &Url,
    auth: &Auth,
    uid: &str,
    existing: Option<(&str, Option<&str>)>,
    text: &str,
) -> Result<(String, Option<String>)> {
    let url = match existing {
        Some((href, _)) => collection.join(href)?,
        None => collection.join(&file_name(uid))?,
    };
    let mut headers = vec![("Content-Type", "text/calendar; charset=utf-8")];
    match existing {
        Some((_, Some(etag))) => headers.push(("If-Match", etag)),
        Some((_, None)) => {}
        None => headers.push(("If-None-Match", "*")),
    }
    let answer = send("PUT", &url, auth, &headers, Some(text))?;
    let answer = answer.successful("saving the event")?;
    Ok((url.path().to_owned(), answer.etag))
}

pub fn delete(collection: &Url, auth: &Auth, href: &str, etag: Option<&str>) -> Result<()> {
    let url = collection.join(href)?;
    let headers: Vec<(&str, &str)> = etag.map(|etag| ("If-Match", etag)).into_iter().collect();
    let answer = send("DELETE", &url, auth, &headers, None)?;
    if answer.status == 404 || answer.ok() {
        return Ok(());
    }
    answer.successful("removing the event")?;
    bail!("The server didn't remove the event")
}
