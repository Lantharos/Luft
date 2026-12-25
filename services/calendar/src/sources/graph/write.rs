use std::collections::{HashMap, HashSet};

use anyhow::{Context, Result, bail};
use chrono::{DateTime, Days, NaiveDate, NaiveTime, Utc};
use serde::Deserialize;
use serde_json::{Map, Value, json};
use url::Url;

use super::client::{Body, Graph};
use super::event::Event;
use super::series::{
    details, details_of, differing, file, forget_ids, master, own_details, recurrence, shown,
};
use crate::bus::Error;
use crate::ics::time::Frame;
use crate::ics::{Component, FixedRepeat, reminder, slot_of, time};

const EVERYTHING: &str = "id,type,seriesMasterId,subject,start,end,isAllDay,location,onlineMeeting,isOnlineMeeting,isReminderOn,reminderMinutesBeforeStart,isOrganizer,originalStart,originalStartTimeZone,recurrence,attendees,hasAttachments,body,categories,showAs,importance,sensitivity";
const OF_A_SERIES: &str = "occurrenceId,cancelledOccurrences,exceptionOccurrences";
/// The name an event has in its file while it's edited.
pub const UID: &str = "event";

/// What Microsoft answers to a change, of which nothing is needed.
#[derive(Deserialize)]
struct Saved {}

/// Which event is meant: one that doesn't repeat, one occurrence or a whole
/// series.
#[derive(Clone)]
pub struct Meant {
    pub id: String,
    pub series: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Exception {
    id: String,
    occurrence_id: String,
}

/// An event taken out of Outlook to be written somewhere else.
pub struct Copied {
    raw: Value,
    pub file: Component,
}

fn unmovable(words: &str) -> anyhow::Error {
    Error::Unmovable(words.to_owned()).into()
}

fn slot_days(event: &Component, frame: &Frame) -> Vec<NaiveDate> {
    event
        .all("EXDATE")
        .flat_map(time::list)
        .map(|slot| frame.wall(slot).date())
        .collect()
}

impl Copied {
    pub fn etag(&self) -> Option<String> {
        self.raw["@odata.etag"].as_str().map(str::to_owned)
    }

    /// The event as a file for a calendar that isn't Microsoft's.
    pub fn file_elsewhere(&self) -> Component {
        let mut file = self.file.clone();
        forget_ids(&mut file);
        file
    }
}

impl Graph {
    /// All there is to know of an event. A series names the occurrences that
    /// were changed on their own without all of what they hold, so each is
    /// asked for.
    fn everything(&self, calendar: &str, meant: &Meant, body: Body) -> Result<Value> {
        let url = self.event_url(calendar, &meant.id)?;
        let ask = |mut url: Url, fields: &str| -> Result<Value> {
            url.query_pairs_mut().append_pair("$select", fields);
            self.get(&url, body, "reading the event")
        };
        if !meant.series {
            return ask(url, EVERYTHING);
        }
        let mut expanded = url;
        expanded
            .query_pairs_mut()
            .append_pair("$expand", "exceptionOccurrences");
        let mut series = ask(expanded, &format!("{EVERYTHING},{OF_A_SERIES}"))?;
        let changed: Option<Vec<Exception>> =
            serde_json::from_value(series["exceptionOccurrences"].take())
                .context("Microsoft's answer couldn't be read")?;
        series["exceptionOccurrences"] = changed
            .iter()
            .flatten()
            .map(|changed| {
                let mut whole = ask(self.event_url(calendar, &changed.id)?, EVERYTHING)?;
                whole["occurrenceId"] = json!(changed.occurrence_id);
                Ok(whole)
            })
            .collect::<Result<_>>()?;
        Ok(series)
    }

    fn event_url(&self, calendar: &str, id: &str) -> Result<Url> {
        self.url(&[calendar, "events", id])
    }

    /// Changes an event through `edit`, which is handed it as a calendar file,
    /// and sends only what became different.
    pub fn change(
        &self,
        calendar: &str,
        meant: &Meant,
        edit: impl FnOnce(&mut Component) -> Result<()>,
    ) -> Result<()> {
        let raw = self.everything(calendar, meant, Body::AsWritten)?;
        let before = file(&raw, UID)?;
        let mut after = before.clone();
        edit(&mut after)?;
        let (old, new) = (master(&before)?, master(&after)?);
        let mut changed = differing(&shown(old), shown(new));
        changed.extend(own_details(&raw, new));
        let was = recurrence(old);
        let is = recurrence(new).ok_or(Error::from(FixedRepeat))?;
        if was.as_ref() != Some(&is) {
            changed.insert("recurrence".to_owned(), is.clone());
        }
        if changed.is_empty() {
            return Ok(());
        }
        let begins_anew = changed.contains_key("recurrence") || changed.contains_key("start");
        let url = self.event_url(calendar, &meant.id)?;
        let etag = raw["@odata.etag"].as_str();
        self.save::<Saved>("PATCH", &url, etag, &changed.into())?;
        if begins_anew && !is.is_null() {
            self.settle(calendar, &meant.id, &after, &raw)?;
        }
        Ok(())
    }

    /// Deletes and changes the occurrences of a series that `file` says were,
    /// which Microsoft forgets when a series moves or is new.
    fn settle(&self, calendar: &str, id: &str, file: &Component, raw: &Value) -> Result<()> {
        let series = master(file)?;
        let frame = series.get("DTSTART").map_or(Frame::Floating, Frame::of);
        let deleted: HashSet<NaiveDate> = slot_days(series, &frame).into_iter().collect();
        let changed: HashMap<NaiveDate, &Component> = file
            .events()
            .filter_map(|event| Some((frame.wall(slot_of(event)?).date(), event)))
            .collect();
        let days = || deleted.iter().chain(changed.keys());
        let (Some(first), Some(last)) = (days().min(), days().max()) else {
            return Ok(());
        };
        let at = |day: NaiveDate| -> DateTime<Utc> {
            frame.at(day.and_time(NaiveTime::MIN)).with_timezone(&Utc)
        };
        let from = at(*first - Days::new(1));
        let to = at(*last + Days::new(2));
        let mut trouble = None;
        for instance in self.instances(calendar, id, from, to)? {
            let Some(day) = instance.slot_day(&frame) else {
                continue;
            };
            let url = self.event_url(calendar, &instance.id)?;
            let done = if deleted.contains(&day) {
                self.delete(&url, None)
            } else if let Some(own) = changed.get(&day) {
                self.settle_one(&url, own, raw)
            } else {
                Ok(())
            };
            trouble = trouble.or(done.err());
        }
        trouble.map_or(Ok(()), Err)
    }

    fn settle_one(&self, url: &Url, own: &Component, raw: &Value) -> Result<()> {
        let now: Value = self.get(url, Body::AsWritten, "reading the event")?;
        let now = file(&now, UID)?;
        let mut changed = differing(&shown(master(&now)?), shown(own));
        changed.extend(own_details(raw, own));
        if !changed.is_empty() {
            self.save::<Saved>("PATCH", url, None, &changed.into())?;
        }
        Ok(())
    }

    /// Deletes an event, one occurrence or a whole series.
    pub fn remove(&self, calendar: &str, id: &str, etag: Option<&str>) -> Result<()> {
        self.delete(&self.event_url(calendar, id)?, etag)
    }

    /// Takes an event, one occurrence or a whole series along to write it
    /// somewhere else, its description as plain text unless that's `outlook` too.
    pub fn copy(&self, calendar: &str, meant: &Meant, outlook: bool) -> Result<Copied> {
        let body = if outlook { Body::AsWritten } else { Body::Text };
        let raw = self.everything(calendar, meant, body)?;
        let has_guests = raw["attendees"]
            .as_array()
            .is_some_and(|guests| !guests.is_empty());
        if has_guests {
            return Err(unmovable("An event with guests stays in its calendar."));
        }
        if raw["hasAttachments"] == true || raw["isOnlineMeeting"] == true {
            return Err(unmovable(
                "An event with attachments or an online meeting stays in its calendar.",
            ));
        }
        let file = file(&raw, UID)?;
        Ok(Copied { raw, file })
    }

    /// Adds the event in `file`, with what `copied` knows of it when it came
    /// from Outlook, and returns Microsoft's id for it.
    pub fn add(
        &self,
        calendar: &str,
        file: &Component,
        copied: Option<&Copied>,
        request: &str,
    ) -> Result<String> {
        let event = master(file)?;
        let holds_too_much = |event: &Component| {
            let alarms = event.children.iter().filter(|child| child.name == "VALARM");
            event.get("ATTACH").is_some() || alarms.count() > usize::from(reminder(event).is_some())
        };
        if file.events().any(holds_too_much) {
            return Err(unmovable(
                "Outlook can't take an event with attachments or several reminders.",
            ));
        }
        let Some(recurrence) = recurrence(event) else {
            bail!(Error::Unmovable(
                "Outlook can't repeat an event like that.".to_owned()
            ));
        };
        let mut body: Map<String, Value> = shown(event);
        body.extend(copied.map_or_else(|| details_of(event), |copied| details(&copied.raw)));
        body.insert("transactionId".to_owned(), json!(request));
        let repeats = !recurrence.is_null();
        if repeats {
            body.insert("recurrence".to_owned(), recurrence);
        }
        let url = self.url(&[calendar, "events"])?;
        let added: Event = self.save("POST", &url, None, &body.into())?;
        if repeats {
            let raw = copied.map_or(&Value::Null, |copied| &copied.raw);
            if let Err(error) = self.settle(calendar, &added.id, file, raw) {
                self.remove(calendar, &added.id, None)?;
                return Err(error);
            }
        }
        Ok(added.id)
    }
}
