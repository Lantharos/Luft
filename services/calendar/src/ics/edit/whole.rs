use std::collections::BTreeSet;

use luft_calendar::types::EventDraft;

use super::super::alarm::set_reminder;
use super::super::component::Component;
use super::super::expand::Length;
use super::super::lines::Property;
use super::super::rule::Rule;
use super::super::time::{self, Frame};
use super::{set_text, set_times, stamp};

const PRODUCT: &str = "-//Lantharos//Luft Calendar//EN";

fn empty_calendar() -> Component {
    let mut calendar = Component::new("VCALENDAR");
    calendar.properties = vec![
        Property::new("VERSION", "2.0"),
        Property::new("PRODID", PRODUCT),
    ];
    calendar
}

pub fn new_event(uid: &str) -> Component {
    let mut event = Component::new("VEVENT");
    event.properties = vec![
        Property::new("UID", uid),
        Property::new("DTSTAMP", stamp()),
        Property::new("CREATED", stamp()),
        Property::new("LAST-MODIFIED", stamp()),
    ];
    event
}

/// A calendar file holding just `new`.
pub fn new_calendar(uid: &str, new: &EventDraft) -> Component {
    let mut event = new_event(uid);
    let frame = if new.all_day {
        Frame::Days
    } else {
        Frame::here()
    };
    let (start, end) = (time::instant(new.start), time::instant(new.end));
    set_times(
        &mut event,
        &frame,
        start,
        Length::between(start, end, new.all_day),
    );
    set_text(&mut event, "SUMMARY", Some(new.title.trim()));
    let location = new.location.as_deref().map(str::trim);
    set_text(
        &mut event,
        "LOCATION",
        location.filter(|location| !location.is_empty()),
    );
    if let Some(rule) = Rule::simple(new.repeat) {
        event.set(Property::new("RRULE", rule.text()));
    }
    set_reminder(&mut event, new.reminder);
    let mut calendar = empty_calendar();
    calendar.children.push(event);
    define_zones(&mut calendar);
    calendar
}

/// Adds the definition of every zone the file's times are in and that it
/// doesn't define yet.
pub fn define_zones(calendar: &mut Component) {
    let defined: BTreeSet<&str> = calendar
        .children
        .iter()
        .filter(|child| child.name == "VTIMEZONE")
        .filter_map(|zone| zone.get("TZID"))
        .map(|tzid| tzid.value.as_str())
        .collect();
    let used: BTreeSet<&str> = calendar
        .events()
        .flat_map(|event| &event.properties)
        .filter_map(|property| property.param("TZID"))
        .filter(|tzid| !defined.contains(tzid))
        .collect();
    let missing: Vec<Component> = used.into_iter().filter_map(time::definition).collect();
    calendar.children.splice(0..0, missing);
}

/// Makes a file a new event of someone's own, for a calendar it wasn't in.
pub fn adopt(calendar: &mut Component, uid: &str) {
    for event in calendar
        .children
        .iter_mut()
        .filter(|child| child.name == "VEVENT")
    {
        event.set(Property::new("UID", uid));
        event.remove("ORGANIZER");
        event.remove("ATTENDEE");
        event.set(Property::new("DTSTAMP", stamp()));
    }
}
