mod change;
mod one;
mod series;
mod whole;

#[cfg(test)]
mod tests;

use chrono::{DateTime, Utc};
use rrule::Tz;

use super::component::Component;
use super::expand::Length;
use super::lines::{Property, escaped};
use super::time::Frame;

pub use change::Change;
pub use one::{change_one, detach, exclude};
pub use series::{FixedRepeat, change_all};
pub use whole::{adopt, define_zones, new_calendar, new_event};

fn stamp() -> String {
    Utc::now().format("%Y%m%dT%H%M%SZ").to_string()
}

/// Marks an event as changed for the people and servers that follow it.
fn touch(event: &mut Component) {
    let revision = event
        .get("SEQUENCE")
        .and_then(|sequence| sequence.value.parse::<u32>().ok())
        .unwrap_or(0);
    event.set(Property::new("SEQUENCE", (revision + 1).to_string()));
    event.set(Property::new("DTSTAMP", stamp()));
    event.set(Property::new("LAST-MODIFIED", stamp()));
}

fn set_text(event: &mut Component, name: &str, text: Option<&str>) {
    match text {
        Some(text) => event.set(Property::new(name, escaped(text))),
        None => event.remove(name),
    }
}

/// Sets where an event is, without what other apps kept of the place it was at.
fn set_place(event: &mut Component, place: Option<&str>) {
    set_text(event, "LOCATION", place);
    event.remove("GEO");
    event.remove("X-APPLE-STRUCTURED-LOCATION");
}

fn set_times(event: &mut Component, frame: &Frame, start: DateTime<Tz>, length: Length) {
    event.remove("DURATION");
    event.set(frame.write("DTSTART", start));
    event.set(frame.write("DTEND", length.end(start)));
}

fn is_event(event: &Component, uid: &str) -> bool {
    event.name == "VEVENT" && event.get("UID").is_some_and(|found| found.value == uid)
}

fn is_master(event: &Component, uid: &str) -> bool {
    is_event(event, uid) && event.get("RECURRENCE-ID").is_none()
}

fn repeats(event: &Component) -> bool {
    event.get("RRULE").is_some() || event.get("RDATE").is_some()
}
