use anyhow::{Context, Result, bail};
use luft_calendar::types::NewEvent;
use url::Url;

use crate::bus::Error;
use crate::hub::Hub;
use crate::ics::{self, Component, time};
use crate::model::{Origin, ids};
use crate::sources::{caldav, graph, reach};
use crate::store::Object;
use crate::sync;

fn read_only() -> anyhow::Error {
    Error::ReadOnly("That calendar can't be changed here.".to_owned()).into()
}

fn gone() -> anyhow::Error {
    Error::Gone("That event isn't there anymore.".to_owned()).into()
}

fn origin(hub: &Hub, calendar: &str) -> Result<Origin> {
    let state = hub.state();
    let calendar = state
        .get(calendar)
        .ok_or_else(|| Error::Gone("That calendar isn't there anymore.".to_owned()))?;
    if !calendar.known.writable {
        return Err(read_only());
    }
    Ok(calendar.known.origin.clone())
}

fn checked(new: &NewEvent) -> Result<()> {
    if new.title.trim().is_empty() {
        bail!(Error::Unreadable("An event needs a title.".to_owned()));
    }
    if new.end < new.start {
        bail!(Error::Unreadable(
            "An event can't end before it starts.".to_owned()
        ));
    }
    Ok(())
}

/// The object holding event `uid`, and its file as it reads now.
fn holding(hub: &Hub, calendar: &str, uid: &str) -> Result<(Object, Component)> {
    let state = hub.state();
    let object = state
        .get(calendar)
        .and_then(|calendar| {
            calendar
                .contents
                .objects
                .iter()
                .find(|object| object.uid() == Some(uid) || object.href == uid)
        })
        .cloned()
        .ok_or_else(gone)?;
    let parsed = object
        .parsed
        .clone()
        .context("That event can't be changed")?;
    Ok((object, parsed))
}

fn store(hub: &Hub, calendar: &str, href: &str, object: Option<Object>) {
    let mut state = hub.state();
    let Some(calendar) = state.get_mut(calendar) else {
        return;
    };
    calendar.contents.objects.retain(|old| old.href != href);
    calendar.contents.objects.extend(object);
    calendar.contents.tag = None;
    hub.save_contents(calendar);
}

/// Saves an event's new file where its calendar lives, or removes it when `calendar_file` is none.
async fn put(
    hub: &Hub,
    calendar: &str,
    origin: &Origin,
    existing: Option<&Object>,
    uid: &str,
    calendar_file: Option<Component>,
) -> Result<()> {
    let href = existing.map_or_else(|| uid.to_owned(), |object| object.href.clone());
    match origin {
        Origin::Local => store(
            hub,
            calendar,
            &href,
            calendar_file.map(|file| Object::ics(href.clone(), None, &file)),
        ),
        Origin::Account {
            account,
            remote,
            graph: false,
        } => {
            let reach = reach(account).await?;
            let collection = Url::parse(remote)?;
            let auth = reach.auth.clone();
            let etag = existing.and_then(|object| object.etag.clone());
            let target = existing.map(|object| object.href.clone());
            let uid = uid.to_owned();
            let saved = tokio::task::spawn_blocking(
                move || -> Result<Option<(String, Option<String>, Component)>> {
                    match calendar_file {
                        Some(file) => {
                            let (href, etag) = caldav::put(
                                &collection,
                                &auth,
                                &uid,
                                target.as_deref().map(|href| (href, etag.as_deref())),
                                &file.written(),
                            )?;
                            Ok(Some((href, etag, file)))
                        }
                        None => {
                            caldav::delete(
                                &collection,
                                &auth,
                                target.as_deref().unwrap_or(&uid),
                                etag.as_deref(),
                            )?;
                            Ok(None)
                        }
                    }
                },
            )
            .await??;
            let object = saved.map(|(href, etag, file)| Object::ics(href, etag, &file));
            store(hub, calendar, &href, object);
        }
        Origin::Account { .. } | Origin::Subscription { .. } => return Err(read_only()),
    }
    hub.changed().await;
    Ok(())
}

async fn on_graph<T: Send + 'static>(
    hub: &Hub,
    calendar: &str,
    account: &str,
    change: impl FnOnce(&crate::sources::http::Auth) -> Result<T> + Send + 'static,
) -> Result<T> {
    let reach = reach(account).await?;
    let auth = reach.auth.clone();
    let done = tokio::task::spawn_blocking(move || change(&auth)).await??;
    sync::calendar(hub, calendar, &reach).await?;
    hub.changed().await;
    Ok(done)
}

pub async fn create(hub: &Hub, calendar: &str, new: NewEvent) -> Result<String> {
    checked(&new)?;
    let origin = origin(hub, calendar)?;
    if let Origin::Account {
        account,
        remote,
        graph: true,
    } = &origin
    {
        let (remote, start) = (remote.clone(), new.start);
        let created = on_graph(hub, calendar, account, move |auth| {
            graph::create(auth, &remote, &new)
        })
        .await?;
        return Ok(ids::event(calendar, start, &created));
    }
    let uid = format!("{}@luft", ids::random());
    let file = ics::new_calendar(&uid, &new, time::local_zone().as_deref());
    put(hub, calendar, &origin, None, &uid, Some(file)).await?;
    Ok(ids::event(calendar, new.start, &uid))
}

pub async fn update(hub: &Hub, event: &str, new: NewEvent) -> Result<()> {
    checked(&new)?;
    let id = ids::parse_event(event).ok_or_else(gone)?;
    let origin = origin(hub, id.calendar)?;
    if let Origin::Account {
        account,
        graph: true,
        ..
    } = &origin
    {
        let uid = id.uid.to_owned();
        return on_graph(hub, id.calendar, account, move |auth| {
            graph::update(auth, &uid, &new)
        })
        .await;
    }
    let (object, mut file) = holding(hub, id.calendar, id.uid)?;
    if !ics::revise(&mut file, id.uid, time::instant(id.start), &new) {
        return Err(gone());
    }
    put(hub, id.calendar, &origin, Some(&object), id.uid, Some(file)).await
}

pub async fn delete(hub: &Hub, event: &str) -> Result<()> {
    let id = ids::parse_event(event).ok_or_else(gone)?;
    let origin = origin(hub, id.calendar)?;
    if let Origin::Account {
        account,
        graph: true,
        ..
    } = &origin
    {
        let uid = id.uid.to_owned();
        return on_graph(hub, id.calendar, account, move |auth| {
            graph::delete(auth, &uid)
        })
        .await;
    }
    let (object, mut file) = holding(hub, id.calendar, id.uid)?;
    let left = ics::exclude(&mut file, id.uid, time::instant(id.start)).then_some(file);
    put(hub, id.calendar, &origin, Some(&object), id.uid, left).await
}
