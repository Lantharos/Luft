mod files;
mod moving;
mod place;

use std::sync::Arc;

use anyhow::{Result, bail};
use chrono::Days;
use luft_calendar::types::{Access, Event, EventDraft, Repeat, Scope};

use crate::bus::Error;
use crate::hub::Hub;
use crate::ics::{self, Change, Rule, time};
use crate::model::ids::{self, EventId};
use place::Place;

/// Which event someone wants to change, how it looked to them, and whether all
/// its occurrences are meant.
pub struct Ask<'a> {
    pub id: EventId<'a>,
    pub version: &'a str,
    pub scope: Scope,
}

impl<'a> Ask<'a> {
    pub fn new(id: &'a str, version: &'a str, scope: Scope) -> Result<Self> {
        Ok(Self {
            id: ids::parse_event(id).ok_or_else(gone)?,
            version,
            scope,
        })
    }
}

fn gone() -> anyhow::Error {
    Error::Gone("That event isn't there anymore.".to_owned()).into()
}

fn read_only() -> anyhow::Error {
    Error::ReadOnly("That can't be changed here.".to_owned()).into()
}

fn changed() -> anyhow::Error {
    Error::Changed("That event changed in the meantime.".to_owned()).into()
}

fn is_changed(error: &anyhow::Error) -> bool {
    matches!(error.downcast_ref(), Some(Error::Changed(_)))
}

/// The event as calendars can hold it: in whole seconds, and in whole days
/// when it's all day.
fn checked(mut new: EventDraft) -> Result<EventDraft> {
    if new.end < new.start {
        bail!(Error::Unreadable(
            "An event can't end before it starts.".to_owned()
        ));
    }
    let (start, end) = (time::instant(new.start), time::instant(new.end));
    if new.all_day {
        let first = time::local_date(start);
        let after = time::local_date(end).max(first + Days::new(1));
        new.start = time::midnight(first).timestamp_millis();
        new.end = time::midnight(after).timestamp_millis();
    } else {
        new.start = start.timestamp() * 1000;
        new.end = end.timestamp() * 1000;
    }
    Ok(new)
}

/// What `new` changes about an event, if that's allowed. One occurrence on its
/// own can't repeat in another way.
fn change(shown: &Event, new: &EventDraft, one: bool) -> Result<Change> {
    let change = Change::between(shown, new);
    if change.title.as_deref() == Some("") {
        bail!(Error::Unreadable("An event needs a title.".to_owned()));
    }
    if one && change.repeat.is_some() {
        bail!(Error::Unreadable(
            "Only all occurrences together can repeat in another way.".to_owned()
        ));
    }
    match shown.access {
        Access::Full => Ok(change),
        Access::Reminder if change.only_reminder() => Ok(change),
        Access::Reminder | Access::None => Err(read_only()),
    }
}

/// Adds an event and returns its id.
pub async fn create(hub: &Arc<Hub>, new: EventDraft) -> Result<String> {
    let mut new = checked(new)?;
    if new.title.trim().is_empty() {
        bail!(Error::Unreadable("An event needs a title.".to_owned()));
    }
    let start = time::When {
        at: time::instant(new.start),
        all_day: new.all_day,
    };
    let rule = match new.repeat {
        Repeat::Custom => new
            .rule
            .and_then(|rule| Rule::parse(&rule).fitted(&start))
            .ok_or_else(|| Error::Unreadable("That's not a way an event can repeat.".to_owned()))?
            .into(),
        named => Rule::simple(named),
    };
    new.rule = rule.map(|rule| rule.text());
    let _writing = hub.writing.lock().await;
    let place = Place::open(hub, &new.calendar_id).await?;
    let uid = ids::random();
    let file = ics::new_calendar(&uid, &new);
    let added = place.add(&uid, file).await;
    place.explained(added).await?;
    Ok(place.id_at(&uid, new.start))
}

/// Makes an event, one of its occurrences or all of them, as `new` says, also
/// in another calendar, and returns the id it has then.
pub async fn update(hub: &Arc<Hub>, ask: &Ask<'_>, new: EventDraft) -> Result<String> {
    let new = checked(new)?;
    let _writing = hub.writing.lock().await;
    let place = Place::open(hub, ask.id.calendar).await?;
    if new.calendar_id != ask.id.calendar {
        let to = Place::open(hub, &new.calendar_id).await?;
        return moving::between(&place, &to, ask, &new).await;
    }
    let updated = place.update(ask, &new).await;
    place.explained(updated).await
}

/// Deletes an event, one of its occurrences or all of them.
pub async fn delete(hub: &Arc<Hub>, ask: &Ask<'_>) -> Result<()> {
    let _writing = hub.writing.lock().await;
    let place = Place::open(hub, ask.id.calendar).await?;
    place.delete(ask, true).await
}
