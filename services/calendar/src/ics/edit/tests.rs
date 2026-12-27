use chrono::{DateTime, Duration};
use luft_calendar::types::{Access, Event, EventDraft, Repeat};
use rrule::Tz;

use super::{Change, change_all, change_one, detach, exclude, new_calendar};
use crate::ics::component::Component;
use crate::ics::expand::{Occurrence, occurrence_at, occurrences};
use crate::ics::time::{self, Clock};

const WEEKLY: &str = "BEGIN:VCALENDAR
BEGIN:VEVENT
UID:standup
SUMMARY:Standup
DESCRIPTION:Bring news
ATTENDEE;PARTSTAT=ACCEPTED:mailto:ada@example.com
URL:https://example.com/board
COLOR:teal
X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij
DTSTART;TZID=Europe/Zagreb:20261102T093000
DTEND;TZID=Europe/Zagreb:20261102T094500
RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261125T235959Z
EXDATE;TZID=Europe/Zagreb:20261104T093000
BEGIN:VALARM
TRIGGER:-PT10M
ACTION:DISPLAY
END:VALARM
BEGIN:VALARM
TRIGGER;RELATED=END:PT0S
ACTION:AUDIO
END:VALARM
END:VEVENT
BEGIN:VEVENT
UID:standup
RECURRENCE-ID;TZID=Europe/Zagreb:20261109T093000
SUMMARY:Standup (moved)
DTSTART;TZID=Europe/Zagreb:20261109T110000
DTEND;TZID=Europe/Zagreb:20261109T111500
END:VEVENT
END:VCALENDAR
";

fn at(value: &str) -> DateTime<Tz> {
    let clock = Clock::Known(time::zone("Europe/Zagreb"));
    time::read(value, &clock).unwrap().at
}

fn calendar(text: &str) -> Component {
    Component::parse_all(text).remove(0)
}

fn shown(occurrence: &Occurrence) -> Event {
    Event {
        id: String::new(),
        calendar_id: String::new(),
        title: occurrence.title.clone(),
        start: occurrence.start.timestamp_millis(),
        end: occurrence.end.timestamp_millis(),
        all_day: occurrence.all_day,
        location: occurrence.location.clone(),
        join_url: None,
        alerts: Vec::new(),
        repeat: occurrence.repeat,
        reminder: occurrence.reminder,
        access: Access::Full,
        version: String::new(),
    }
}

fn unchanged(event: &Event) -> EventDraft {
    EventDraft {
        calendar_id: String::new(),
        title: event.title.clone(),
        start: event.start,
        end: event.end,
        all_day: event.all_day,
        location: event.location.clone(),
        repeat: event.repeat,
        rule: None,
        reminder: event.reminder,
    }
}

/// Changes every occurrence through the dialog opened on the one in `slot`.
fn all(calendar: &mut Component, slot: &str, edit: impl FnOnce(&mut EventDraft)) {
    let slot = Some(at(slot));
    let shown = shown(&occurrence_at(calendar, "standup", slot).unwrap());
    let mut new = unchanged(&shown);
    edit(&mut new);
    let change = Change::between(&shown, &new);
    change_all(calendar, "standup", slot, &shown, &change, &new).unwrap();
}

fn one(calendar: &mut Component, slot: &str, edit: impl FnOnce(&mut EventDraft)) {
    let slot = Some(at(slot));
    let shown = shown(&occurrence_at(calendar, "standup", slot).unwrap());
    let mut new = unchanged(&shown);
    edit(&mut new);
    let change = Change::between(&shown, &new);
    assert!(change_one(calendar, "standup", slot, &change, &new));
}

fn move_to(new: &mut EventDraft, start: &str, minutes: i64) {
    new.start = at(start).timestamp_millis();
    new.end = new.start + minutes * 60_000;
}

fn starts(calendar: &Component) -> Vec<(String, String)> {
    let reread = Component::parse_all(&calendar.written()).remove(0);
    occurrences(&reread, at("20261001T000000"), at("20270201T000000"))
        .into_iter()
        .map(|occurrence| {
            let start = occurrence.start.with_timezone(&time::zone("Europe/Zagreb"));
            (
                start.format("%m-%d %H:%M").to_string(),
                occurrence.title.clone(),
            )
        })
        .collect()
}

fn pairs(expected: &[(&str, &str)]) -> Vec<(String, String)> {
    expected
        .iter()
        .map(|(start, title)| ((*start).to_owned(), (*title).to_owned()))
        .collect()
}

#[test]
fn repeating_events_keep_their_zone_exceptions_and_moves() {
    let calendar = calendar(WEEKLY);
    assert_eq!(
        starts(&calendar),
        pairs(&[
            ("11-02 09:30", "Standup"),
            ("11-09 11:00", "Standup (moved)"),
            ("11-11 09:30", "Standup"),
            ("11-16 09:30", "Standup"),
            ("11-18 09:30", "Standup"),
            ("11-23 09:30", "Standup"),
            ("11-25 09:30", "Standup"),
        ])
    );
    let first = occurrence_at(&calendar, "standup", Some(at("20261102T093000"))).unwrap();
    assert_eq!(first.end - first.start, Duration::minutes(15));
    assert_eq!((first.repeat, first.reminder), (Repeat::Custom, Some(10)));
    assert_eq!(
        first.alerts,
        vec![at("20261102T092000"), at("20261102T094500")]
    );
    assert_eq!(
        occurrence_at(&calendar, "standup", Some(at("20261104T093000"))),
        None
    );
}

#[test]
fn all_day_events_span_whole_local_days() {
    let text = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:trip\nSUMMARY:Trip\nDTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261227\nEND:VEVENT\nEND:VCALENDAR\n";
    let day = |value| time::read(value, &Clock::Known(Tz::LOCAL)).unwrap().at;
    let found = occurrences(&calendar(text), day("20261226"), day("20261227"));
    assert_eq!(found.len(), 1);
    assert!(found[0].all_day);
    assert_eq!(found[0].end, day("20261227"));
}

#[test]
fn moving_a_series_to_another_day_takes_everything_along() {
    let mut series = calendar(WEEKLY);
    all(&mut series, "20261116T093000", |new| {
        move_to(new, "20261117T100000", 30);
    });
    assert_eq!(
        starts(&series),
        pairs(&[
            ("11-03 10:00", "Standup"),
            ("11-10 11:30", "Standup (moved)"),
            ("11-12 10:00", "Standup"),
            ("11-17 10:00", "Standup"),
            ("11-19 10:00", "Standup"),
            ("11-24 10:00", "Standup"),
            ("11-26 10:00", "Standup"),
        ])
    );
    let written = series.written();
    for line in [
        "RRULE:FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261126T090000Z\r\n",
        "EXDATE;TZID=Europe/Zagreb:20261105T100000\r\n",
        "RECURRENCE-ID;TZID=Europe/Zagreb:20261110T100000\r\n",
    ] {
        assert!(written.contains(line), "{written}");
    }
}

#[test]
fn deleted_occurrences_stay_deleted_when_days_of_the_month_move_unevenly() {
    let mut series = calendar(
        "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:standup\nSUMMARY:Review\nDTSTART;TZID=Europe/Zagreb:20261103T090000\nDTEND;TZID=Europe/Zagreb:20261103T100000\nRRULE:FREQ=MONTHLY;BYDAY=1TU;COUNT=3\nEXDATE;TZID=Europe/Zagreb:20261201T090000\nEND:VEVENT\nEND:VCALENDAR\n",
    );
    all(&mut series, "20270105T090000", |new| {
        move_to(new, "20270106T090000", 60);
    });
    assert_eq!(
        starts(&series),
        pairs(&[("11-04 09:00", "Review"), ("01-06 09:00", "Review")])
    );
}

#[test]
fn a_series_keeps_its_hour_across_clock_changes() {
    let mut series = calendar(
        "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:standup\nSUMMARY:Run\nDTSTART;TZID=Europe/Zagreb:20261017T080000\nDTEND;TZID=Europe/Zagreb:20261017T090000\nRRULE:FREQ=WEEKLY;COUNT=3\nEND:VEVENT\nEND:VCALENDAR\n",
    );
    all(&mut series, "20261024T080000", |new| {
        move_to(new, "20261026T080000", 60);
    });
    assert_eq!(
        starts(&series),
        pairs(&[
            ("10-19 08:00", "Run"),
            ("10-26 08:00", "Run"),
            ("11-02 08:00", "Run"),
        ])
    );
}

#[test]
fn changing_one_occurrence_leaves_the_others_and_all_it_does_not_show() {
    let mut series = calendar(WEEKLY);
    one(&mut series, "20261118T093000", |new| {
        new.title = "Demo".into();
        new.location = Some("Room 2".into());
        new.reminder = Some(60);
        move_to(new, "20261119T140000", 45);
    });
    let changed = occurrence_at(&series, "standup", Some(at("20261118T093000"))).unwrap();
    assert_eq!(changed.start, at("20261119T140000"));
    assert_eq!(changed.location.as_deref(), Some("Room 2"));
    let next = occurrence_at(&series, "standup", Some(at("20261123T093000"))).unwrap();
    assert_eq!((next.title.as_str(), next.reminder), ("Standup", Some(10)));
    let event = series.events().last().unwrap().written();
    for kept in [
        "RECURRENCE-ID;TZID=Europe/Zagreb:20261118T093000",
        "DESCRIPTION:Bring news",
        "ATTENDEE;PARTSTAT=ACCEPTED:mailto:ada@example.com",
        "URL:https://example.com/board",
        "COLOR:teal",
        "X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij",
        "TRIGGER:-PT60M",
        "TRIGGER;RELATED=END:PT0S",
    ] {
        assert!(event.contains(&format!("{kept}\r\n")), "{event}");
    }
    assert!(!event.contains("RRULE") && !event.contains("EXDATE"));
}

#[test]
fn a_new_title_for_all_spares_occurrences_with_their_own() {
    let mut series = calendar(WEEKLY);
    one(&mut series, "20261118T093000", |new| {
        new.location = Some("Room 2".into());
    });
    all(&mut series, "20261116T093000", |new| {
        new.title = "Daily".into();
        new.reminder = None;
    });
    let titles: Vec<String> = starts(&series)
        .into_iter()
        .map(|(_, title)| title)
        .collect();
    assert_eq!(
        titles,
        [
            "Daily",
            "Standup (moved)",
            "Daily",
            "Daily",
            "Daily",
            "Daily",
            "Daily"
        ]
    );
    let moved = occurrence_at(&series, "standup", Some(at("20261118T093000"))).unwrap();
    assert_eq!(moved.location.as_deref(), Some("Room 2"));
    assert_eq!((moved.reminder, moved.alerts.len()), (None, 1));
    assert!(series.written().contains("UNTIL=20261125T235959Z"));
}

#[test]
fn editing_a_moved_occurrence_for_all_moves_the_rest_by_as_much() {
    let mut series = calendar(WEEKLY);
    all(&mut series, "20261109T093000", |new| {
        move_to(new, "20261109T120000", 15);
    });
    assert_eq!(
        starts(&series)[..3],
        pairs(&[
            ("11-02 10:30", "Standup"),
            ("11-09 12:00", "Standup (moved)"),
            ("11-11 10:30", "Standup"),
        ])
    );
}

#[test]
fn picking_another_repeat_keeps_the_start_and_the_day_shown() {
    let mut series = calendar(WEEKLY);
    all(&mut series, "20261118T093000", |new| {
        new.repeat = Repeat::Weekly;
    });
    assert_eq!(
        starts(&series)[..4],
        pairs(&[
            ("11-11 09:30", "Standup"),
            ("11-18 09:30", "Standup"),
            ("11-25 09:30", "Standup"),
            ("12-02 09:30", "Standup"),
        ])
    );
    let mut single = calendar(WEEKLY);
    all(&mut single, "20261109T093000", |new| {
        new.repeat = Repeat::Never;
    });
    assert_eq!(
        starts(&single),
        pairs(&[("11-09 11:00", "Standup (moved)")])
    );
}

#[test]
fn a_series_can_become_all_day_and_back() {
    let midnight = |value| {
        time::read(value, &Clock::Known(Tz::LOCAL))
            .unwrap()
            .at
            .timestamp_millis()
    };
    let mut series = calendar(WEEKLY);
    all(&mut series, "20261116T093000", |new| {
        new.all_day = true;
        new.start = midnight("20261116");
        new.end = midnight("20261117");
    });
    let written = series.written();
    for line in [
        "DTSTART;VALUE=DATE:20261102\r\nDTEND;VALUE=DATE:20261103\r\n",
        "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261125\r\n",
        "EXDATE;VALUE=DATE:20261104\r\n",
        "RECURRENCE-ID;VALUE=DATE:20261109\r\n",
    ] {
        assert!(written.contains(line), "{written}");
    }
    assert_eq!(starts(&series).len(), 7);
}

#[test]
fn deleting_one_occurrence_leaves_the_rest_until_none_is_left() {
    let mut series = calendar(
        "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:standup\nDTSTART;TZID=Europe/Zagreb:20261102T093000\nRRULE:FREQ=DAILY;COUNT=2\nEND:VEVENT\nEND:VCALENDAR\n",
    );
    assert!(exclude(&mut series, "standup", at("20261102T093000")));
    assert_eq!(starts(&series).len(), 1);
    assert!(!exclude(&mut series, "standup", at("20261103T093000")));
}

#[test]
fn one_occurrence_can_leave_its_series() {
    let alone = detach(&calendar(WEEKLY), "standup", at("20261116T093000")).unwrap();
    assert_eq!(starts(&alone), pairs(&[("11-16 09:30", "Standup")]));
    assert!(alone.written().contains("DESCRIPTION:Bring news"));
}

#[test]
fn new_events_read_back_as_written() {
    let new = EventDraft {
        calendar_id: String::new(),
        title: "Lunch, with Ada".into(),
        start: at("20261120T120000").timestamp_millis(),
        end: at("20261120T130000").timestamp_millis(),
        all_day: false,
        location: Some("https://meet.google.com/abc-defg-hij".into()),
        repeat: Repeat::Monthly,
        rule: Some("FREQ=MONTHLY".into()),
        reminder: Some(0),
    };
    let written = new_calendar("lunch", &new).written();
    let found = occurrences(
        &calendar(&written),
        at("20261220T000000"),
        at("20261221T000000"),
    );
    assert_eq!(found[0].title, "Lunch, with Ada");
    assert_eq!(
        found[0].join_url.as_deref(),
        Some("https://meet.google.com/abc-defg-hij")
    );
    assert_eq!(found[0].alerts, vec![found[0].start]);
    assert_eq!(
        (found[0].repeat, found[0].reminder),
        (Repeat::Monthly, Some(0))
    );
}

/// A weekly series by a clock only its file knows: Zagreb's until 2026, and an
/// hour ahead of UTC all year after that.
const OFFICE: &str = "BEGIN:VCALENDAR
BEGIN:VTIMEZONE
TZID:Customized Time Zone
X-NOTE:As the office wrote it
BEGIN:STANDARD
DTSTART:16010101T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU;UNTIL=20260329T010000Z
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
UID:standup
SUMMARY:Standup
DTSTART;TZID=Customized Time Zone:20260928T093000
DTEND;TZID=Customized Time Zone:20260928T094500
RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20270419T073000Z
EXDATE;TZID=Customized Time Zone:20261026T093000
END:VEVENT
END:VCALENDAR
";

#[test]
fn a_zone_only_the_file_knows_is_followed_and_kept() {
    let mut office = calendar(OFFICE);
    let hours = |office: &Component| -> Vec<String> {
        occurrences(office, at("20260901T000000"), at("20270601T000000"))
            .iter()
            .map(|occurrence| {
                let utc = occurrence.start.with_timezone(&chrono::Utc);
                utc.format("%m%d %H%M").to_string()
            })
            .collect()
    };
    let before = hours(&office);
    assert_eq!(before.len(), 14);
    assert_eq!(before[..3], ["0928 0730", "1012 0730", "1109 0830"]);
    assert_eq!(before[11..], ["0315 0830", "0329 0830", "0412 0830"]);

    let slot = Some(at("20261109T083000Z"));
    let shown = shown(&occurrence_at(&office, "standup", slot).unwrap());
    let mut new = unchanged(&shown);
    new.start += 24 * 60 * 60_000;
    new.end += 24 * 60 * 60_000;
    let change = Change::between(&shown, &new);
    change_all(&mut office, "standup", slot, &shown, &change, &new).unwrap();
    let after = hours(&calendar(&office.written()));
    assert_eq!(after.len(), 14);
    assert_eq!(after[..3], ["0929 0730", "1013 0730", "1110 0830"]);
    assert_eq!(after[13], "0413 0830");

    let written = office.written();
    let definition = |file: &str| {
        let file = file.replace("\r\n", "\n");
        let end = file.find("END:VTIMEZONE").unwrap();
        file[file.find("BEGIN:VTIMEZONE").unwrap()..end].to_owned()
    };
    assert_eq!(definition(&written), definition(OFFICE));
    assert_eq!(written.matches("BEGIN:VTIMEZONE").count(), 1);
    assert!(written.contains("DTSTART;TZID=Customized Time Zone:20260929T093000"));
    assert!(written.contains("EXDATE;TZID=Customized Time Zone:20261027T093000"));
}
