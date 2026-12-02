use chrono::{DateTime, Utc};
use luft_calendar::types::NewEvent;
use rrule::Tz;

use super::component::Component;
use super::lines::{Property, escaped};
use super::time;

const PRODUCT: &str = "-//Lantharos//Luft Calendar//EN";

fn stamp() -> String {
    Utc::now().format("%Y%m%dT%H%M%SZ").to_string()
}

fn alarm(minutes: u32) -> Component {
    let mut alarm = Component::new("VALARM");
    alarm.properties = vec![
        Property::new("ACTION", "DISPLAY"),
        Property::new("DESCRIPTION", "Reminder"),
        Property::new("TRIGGER", format!("-PT{minutes}M")),
    ];
    alarm
}

fn set_text(event: &mut Component, name: &str, text: Option<&str>) {
    match text.map(str::trim).filter(|text| !text.is_empty()) {
        Some(text) => event.set(Property::new(name, escaped(text))),
        None => event.remove(name),
    }
}

fn set_times(
    event: &mut Component,
    start: DateTime<Tz>,
    end: DateTime<Tz>,
    all_day: bool,
    zone: Option<&str>,
) {
    event.remove("DURATION");
    if all_day {
        event.set(time::write_date("DTSTART", start));
        event.set(time::write_date("DTEND", end.max(start)));
    } else {
        event.set(time::write("DTSTART", start, zone));
        event.set(time::write("DTEND", end.max(start), zone));
    }
}

fn describe(event: &mut Component, new: &NewEvent) {
    set_text(event, "SUMMARY", Some(&new.title));
    set_text(event, "LOCATION", new.location.as_deref());
    match new
        .join_url
        .as_deref()
        .map(str::trim)
        .filter(|url| !url.is_empty())
    {
        Some(url) => event.set(Property::new("URL", url)),
        None => event.remove("URL"),
    }
    if let Some(minutes) = new.alert {
        event.children.retain(|child| child.name != "VALARM");
        event.children.push(alarm(minutes));
    }
    event.set(Property::new("DTSTAMP", stamp()));
    event.set(Property::new("LAST-MODIFIED", stamp()));
}

/// A calendar file holding just `new`, its times in `zone` when there is one.
pub fn new_calendar(uid: &str, new: &NewEvent, zone: Option<&str>) -> Component {
    let mut event = Component::new("VEVENT");
    event.set(Property::new("UID", uid));
    event.set(Property::new("CREATED", stamp()));
    set_times(
        &mut event,
        time::instant(new.start),
        time::instant(new.end),
        new.all_day,
        zone,
    );
    describe(&mut event, new);
    let mut calendar = Component::new("VCALENDAR");
    calendar.properties = vec![
        Property::new("VERSION", "2.0"),
        Property::new("PRODID", PRODUCT),
    ];
    calendar.children.push(event);
    calendar
}

fn is_occurrence(event: &Component, uid: &str, start: DateTime<Tz>) -> bool {
    event.get("UID").is_some_and(|found| found.value == uid)
        && event
            .get("RECURRENCE-ID")
            .and_then(time::of)
            .is_some_and(|moved| moved.at == start)
}

fn is_master(event: &Component, uid: &str) -> bool {
    event.get("UID").is_some_and(|found| found.value == uid) && event.get("RECURRENCE-ID").is_none()
}

/// Changes the event `uid` in `calendar` to read as `new`. When `occurrence`,
/// one of a repeating event's starts, was moved on its own, only it changes;
/// otherwise the whole event moves by as much as that occurrence did.
pub fn revise(
    calendar: &mut Component,
    uid: &str,
    occurrence: DateTime<Tz>,
    new: &NewEvent,
) -> bool {
    let (start, end) = (time::instant(new.start), time::instant(new.end));
    let moved = calendar
        .children
        .iter()
        .position(|event| is_occurrence(event, uid, occurrence));
    let index = match moved.or_else(|| {
        calendar
            .children
            .iter()
            .position(|event| is_master(event, uid))
    }) {
        Some(index) => index,
        None => return false,
    };
    let event = &mut calendar.children[index];
    let original = event.get("DTSTART").and_then(time::of);
    let zone = event
        .get("DTSTART")
        .and_then(|start| start.param("TZID"))
        .map(str::to_owned);
    let (start, end) = match original {
        Some(first) if moved.is_none() && first.at != occurrence => (
            first.at + (start - occurrence),
            first.at + (end - occurrence),
        ),
        _ => (start, end),
    };
    set_times(event, start, end, new.all_day, zone.as_deref());
    describe(event, new);
    let sequence = event
        .get("SEQUENCE")
        .and_then(|sequence| sequence.value.parse::<u32>().ok())
        .unwrap_or(0);
    event.set(Property::new("SEQUENCE", (sequence + 1).to_string()));
    true
}

/// Leaves one occurrence out of a repeating event, or the whole event out
/// when it doesn't repeat. Returns whether anything of the event is left.
pub fn exclude(calendar: &mut Component, uid: &str, occurrence: DateTime<Tz>) -> bool {
    calendar
        .children
        .retain(|event| !is_occurrence(event, uid, occurrence));
    let Some(master) = calendar
        .children
        .iter_mut()
        .find(|event| is_master(event, uid))
    else {
        return calendar.events().next().is_some();
    };
    let repeats = master.get("RRULE").is_some() || master.get("RDATE").is_some();
    if !repeats {
        calendar.children.retain(|event| !is_master(event, uid));
        return calendar.events().next().is_some();
    }
    let start = master.get("DTSTART").and_then(time::of);
    let zone = master
        .get("DTSTART")
        .and_then(|start| start.param("TZID"))
        .map(str::to_owned);
    let excluded = match start {
        Some(start) if start.all_day => time::write_date("EXDATE", occurrence),
        _ => time::write("EXDATE", occurrence, zone.as_deref()),
    };
    master.properties.push(excluded);
    master.set(Property::new("DTSTAMP", stamp()));
    true
}

#[cfg(test)]
mod tests {
    use chrono::Duration;
    use luft_calendar::types::NewEvent;

    use super::{exclude, new_calendar, revise};
    use crate::ics::component::Component;
    use crate::ics::expand::occurrences;
    use crate::ics::time;

    const WEEKLY: &str = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:standup\r\nSUMMARY:Standup\r\nDTSTART;TZID=Europe/Zagreb:20261102T093000\r\nDTEND;TZID=Europe/Zagreb:20261102T094500\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261231T235959Z\r\nEXDATE;TZID=Europe/Zagreb:20261104T093000\r\nBEGIN:VALARM\r\nTRIGGER:-PT10M\r\nACTION:DISPLAY\r\nEND:VALARM\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:standup\r\nRECURRENCE-ID;TZID=Europe/Zagreb:20261109T093000\r\nSUMMARY:Standup (moved)\r\nDTSTART;TZID=Europe/Zagreb:20261109T110000\r\nDTEND;TZID=Europe/Zagreb:20261109T111500\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";

    fn at(value: &str) -> chrono::DateTime<rrule::Tz> {
        time::read(value, Some("Europe/Zagreb")).unwrap().at
    }

    fn calendar(text: &str) -> Component {
        Component::parse_all(text).remove(0)
    }

    #[test]
    fn repeating_events_keep_their_zone_exceptions_and_moves() {
        let found = occurrences(
            &calendar(WEEKLY),
            at("20261101T000000"),
            at("20261112T000000"),
        );
        let starts: Vec<_> = found
            .iter()
            .map(|occurrence| (occurrence.title.as_str(), occurrence.start))
            .collect();
        assert_eq!(
            starts,
            vec![
                ("Standup", at("20261102T093000")),
                ("Standup (moved)", at("20261109T110000")),
                ("Standup", at("20261111T093000")),
            ]
        );
        assert_eq!(found[0].end - found[0].start, Duration::minutes(15));
        assert_eq!(found[0].alerts, vec![at("20261102T092000")]);
        assert_eq!(found[1].alerts, vec![at("20261109T105000")]);
    }

    #[test]
    fn all_day_events_span_whole_local_days() {
        let text = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:trip\nSUMMARY:Trip\nDTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261227\nEND:VEVENT\nEND:VCALENDAR\n";
        let found = occurrences(
            &calendar(text),
            time::read("20261226", None).unwrap().at,
            time::read("20261227", None).unwrap().at,
        );
        assert_eq!(found.len(), 1);
        assert!(found[0].all_day);
        assert_eq!(found[0].end, time::read("20261227", None).unwrap().at);
    }

    #[test]
    fn edits_move_the_whole_series_and_exclusions_skip_one() {
        let mut series = calendar(WEEKLY);
        let new = NewEvent {
            title: "Daily sync".into(),
            start: at("20261111T100000").timestamp_millis(),
            end: at("20261111T103000").timestamp_millis(),
            all_day: false,
            location: Some("Room 2".into()),
            join_url: None,
            alert: None,
        };
        assert!(revise(&mut series, "standup", at("20261111T093000"), &new));
        assert!(exclude(&mut series, "standup", at("20261116T100000")));
        let reread = calendar(&series.written());
        let found = occurrences(&reread, at("20261116T000000"), at("20261119T000000"));
        assert_eq!(found.len(), 1);
        assert_eq!(
            (found[0].title.as_str(), found[0].start),
            ("Daily sync", at("20261118T100000"))
        );
        assert_eq!(found[0].location.as_deref(), Some("Room 2"));
        assert_eq!(found[0].end - found[0].start, Duration::minutes(30));
    }

    #[test]
    fn new_events_read_back_as_written() {
        let new = NewEvent {
            title: "Lunch, with Ada".into(),
            start: at("20261120T120000").timestamp_millis(),
            end: at("20261120T130000").timestamp_millis(),
            all_day: false,
            location: None,
            join_url: Some("https://meet.google.com/abc-defg-hij".into()),
            alert: Some(15),
        };
        let written = new_calendar("lunch", &new, Some("Europe/Zagreb")).written();
        assert!(written.contains("DTSTART;TZID=Europe/Zagreb:20261120T120000"));
        let found = occurrences(
            &calendar(&written),
            at("20261120T000000"),
            at("20261121T000000"),
        );
        assert_eq!(found[0].title, "Lunch, with Ada");
        assert_eq!(
            found[0].join_url.as_deref(),
            Some("https://meet.google.com/abc-defg-hij")
        );
        assert_eq!(found[0].alerts, vec![at("20261120T114500")]);
        assert!(!exclude(
            &mut calendar(&written),
            "lunch",
            at("20261120T120000")
        ));
    }
}
