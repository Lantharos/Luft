use std::hash::{DefaultHasher, Hash, Hasher};

use luft_calendar::types::{Access, Event};

use super::{Known, ids};
use crate::ics::{self, Component, Occurrence};
use crate::store::Instance;

/// Tells apart what the event dialog shows of an event before and after a
/// change, wherever that was made.
fn version(event: &Event) -> String {
    let mut hasher = DefaultHasher::new();
    (
        &event.title,
        (event.start, event.end, event.all_day),
        &event.location,
        event.repeat,
        event.reminder,
        event.access,
    )
        .hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

fn access(known: &Known, invited: bool) -> Access {
    match (known.writable, invited) {
        (false, _) => Access::None,
        (true, true) => Access::Reminder,
        (true, false) => Access::Full,
    }
}

/// An occurrence of an event in a calendar's `file`.
pub fn from_file(known: &Known, file: &Component, occurrence: Occurrence) -> Event {
    let invited = file.events().any(|event| {
        event
            .get("UID")
            .is_some_and(|uid| uid.value == occurrence.uid)
            && ics::invited(event, &known.addresses)
    });
    let slot = occurrence.slot.map(|slot| slot.timestamp_millis());
    let mut event = Event {
        id: ids::event(&known.id, slot, &occurrence.uid),
        calendar_id: known.id.clone(),
        title: occurrence.title,
        start: occurrence.start.timestamp_millis(),
        end: occurrence.end.timestamp_millis(),
        all_day: occurrence.all_day,
        location: occurrence.location,
        join_url: occurrence.join_url,
        alerts: occurrence
            .alerts
            .iter()
            .map(|alert| alert.timestamp_millis())
            .collect(),
        repeat: occurrence.repeat,
        reminder: occurrence.reminder,
        access: access(known, invited),
        version: String::new(),
    };
    event.version = version(&event);
    event
}

/// An occurrence as Microsoft worked it out.
pub fn from_outlook(known: &Known, id: &str, instance: &Instance) -> Event {
    let mut event = Event {
        id: ids::event(&known.id, None, id),
        calendar_id: known.id.clone(),
        title: instance.title.clone(),
        start: instance.start,
        end: instance.end,
        all_day: instance.all_day,
        location: instance.location.clone(),
        join_url: instance.join_url.clone(),
        alerts: instance
            .reminder
            .map(|minutes| instance.start - i64::from(minutes) * 60_000)
            .into_iter()
            .collect(),
        repeat: instance.repeat,
        reminder: instance.reminder,
        access: access(known, instance.invited),
        version: String::new(),
    };
    event.version = version(&event);
    event
}
