use std::collections::HashMap;

use anyhow::Result;
use chrono::{DateTime, Utc};
use luft_calendar::types::Repeat;
use rrule::Tz;
use serde::Deserialize;
use url::Url;

use super::client::{Body, Graph};
use super::event::{Event, FIELDS};
use crate::bus::Error;
use crate::store::{Data, Object, Objects};

const MOST_ON_A_PAGE: &str = "250";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Calendar {
    id: String,
    name: String,
    #[serde(default)]
    hex_color: String,
    #[serde(default)]
    can_edit: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Rights {
    can_edit: bool,
}

/// A calendar in someone's Outlook.
pub struct Offered {
    pub id: String,
    pub title: String,
    pub color: Option<String>,
    pub writable: bool,
}

/// An event as Microsoft has it now.
pub struct Current {
    pub object: Object,
    /// Where in its series an occurrence belongs.
    pub slot: Option<DateTime<Tz>>,
}

/// What `work` found, or none when the event is gone.
pub fn unless_gone<T>(found: Result<T>) -> Result<Option<T>> {
    match found {
        Ok(found) => Ok(Some(found)),
        Err(error) if matches!(error.downcast_ref(), Some(Error::Gone(_))) => Ok(None),
        Err(error) => Err(error),
    }
}

fn within(url: &mut Url, from: DateTime<Utc>, to: DateTime<Utc>) {
    url.query_pairs_mut()
        .append_pair("startDateTime", &from.to_rfc3339())
        .append_pair("endDateTime", &to.to_rfc3339())
        .append_pair("$top", MOST_ON_A_PAGE)
        .append_pair("$select", FIELDS);
}

/// How the series that haven't changed since `cached` was read repeat.
fn repeats_known(events: &[Event], cached: &Objects) -> HashMap<String, Repeat> {
    let cached: HashMap<&str, &Object> = cached
        .objects
        .iter()
        .map(|object| (object.href.as_str(), object))
        .collect();
    events
        .iter()
        .filter_map(|event| {
            let object = cached.get(event.id.as_str())?;
            let Data::Instance(instance) = &object.data else {
                return None;
            };
            let same = object.etag.is_some() && object.etag == event.etag;
            same.then(|| Some((event.series_master_id.clone()?, instance.repeat)))?
        })
        .collect()
}

impl Graph {
    pub fn calendars(&self) -> Result<Vec<Offered>> {
        let mut url = self.url(&[])?;
        url.query_pairs_mut()
            .append_pair("$select", "id,name,hexColor,canEdit");
        Ok(self
            .pages::<Calendar>(url, "looking for calendars")?
            .into_iter()
            .map(|calendar| Offered {
                id: calendar.id,
                title: calendar.name,
                color: Some(calendar.hex_color).filter(|color| !color.is_empty()),
                writable: calendar.can_edit,
            })
            .collect())
    }

    /// Whether events in `calendar` can still be changed.
    pub fn writable(&self, calendar: &str) -> Result<bool> {
        let mut url = self.url(&[calendar])?;
        url.query_pairs_mut().append_pair("$select", "canEdit");
        let rights: Rights = self.get(&url, Body::AsWritten, "looking at the calendar")?;
        Ok(rights.can_edit)
    }

    pub(super) fn event(&self, calendar: &str, id: &str) -> Result<Event> {
        let mut url = self.url(&[calendar, "events", id])?;
        url.query_pairs_mut().append_pair("$select", FIELDS);
        self.get(&url, Body::AsWritten, "reading the event")
    }

    /// Every occurrence from `from` to `to` in one of someone's Outlook
    /// calendars, as Microsoft works them out.
    pub fn sync(
        &self,
        calendar: &str,
        cached: &Objects,
        from: DateTime<Utc>,
        to: DateTime<Utc>,
    ) -> Result<Objects> {
        let mut url = self.url(&[calendar, "calendarView"])?;
        within(&mut url, from, to);
        let events: Vec<Event> = self.pages(url, "reading events")?;
        let mut repeats = repeats_known(&events, cached);
        for series in events
            .iter()
            .filter_map(|event| event.series_master_id.as_ref())
        {
            if !repeats.contains_key(series) {
                let repeat = unless_gone(self.event(calendar, series))?
                    .map_or(Repeat::Custom, |series| series.repeat());
                repeats.insert(series.clone(), repeat);
            }
        }
        let objects = events
            .iter()
            .filter_map(|event| {
                let repeat = event
                    .series_master_id
                    .as_ref()
                    .map(|series| repeats[series]);
                event.object(repeat.unwrap_or_default())
            })
            .collect();
        Ok(Objects { tag: None, objects })
    }

    /// An event or one occurrence of it as it is now, or none when it's gone.
    pub fn read(&self, calendar: &str, id: &str) -> Result<Option<Current>> {
        match unless_gone(self.event(calendar, id))? {
            Some(event) => self.placed(calendar, &event),
            None => Ok(None),
        }
    }

    fn placed(&self, calendar: &str, event: &Event) -> Result<Option<Current>> {
        let (repeat, slot) = match &event.series_master_id {
            Some(series) => {
                let series = self.event(calendar, series)?;
                let day = event.slot_day(&series.frame());
                (series.repeat(), day.and_then(|day| series.slot_on(day)))
            }
            None => (Repeat::Never, None),
        };
        Ok(event.object(repeat).map(|object| Current { object, slot }))
    }

    /// All there is of an event from `from` to `to`: itself, or its occurrences
    /// when it repeats.
    pub fn occurrences(
        &self,
        calendar: &str,
        id: &str,
        from: DateTime<Utc>,
        to: DateTime<Utc>,
    ) -> Result<Vec<Object>> {
        let Some(event) = unless_gone(self.event(calendar, id))? else {
            return Ok(Vec::new());
        };
        if !event.is_series() {
            let current = self.placed(calendar, &event)?;
            return Ok(current.map(|current| current.object).into_iter().collect());
        }
        let repeat = event.repeat();
        Ok(self
            .instances(calendar, id, from, to)?
            .iter()
            .filter_map(|event| event.object(repeat))
            .collect())
    }

    pub(super) fn instances(
        &self,
        calendar: &str,
        series: &str,
        from: DateTime<Utc>,
        to: DateTime<Utc>,
    ) -> Result<Vec<Event>> {
        let mut url = self.url(&[calendar, "events", series, "instances"])?;
        within(&mut url, from, to);
        self.pages(url, "reading events")
    }
}
