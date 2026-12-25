use chrono::{Datelike, Days, NaiveDate, Utc};
use luft_calendar::types::{Repeat, Scope};
use serde_json::{Value, json};

use super::servers::Outlook;
use super::{Desk, ONE_MINUTE, at, new_event, refusal};
use crate::bus::Error;
use crate::ics::time;
use crate::writes;

const SERIES: &str = "series=";
const ZONE: &str = "Central European Standard Time";

/// A day counted from a Monday some weeks from now, because only events
/// around today are kept from Outlook.
fn day(offset: u64) -> NaiveDate {
    let soon = Utc::now().date_naive() + Days::new(30);
    soon - Days::new(soon.weekday().num_days_from_monday().into()) + Days::new(offset)
}

fn on(offset: u64, clock: &str) -> i64 {
    at(&format!("{}T{clock}00", day(offset).format("%Y%m%d")))
}

/// A file with events from November 2026 on, moved to the weeks from now.
pub fn upcoming(file: &str) -> String {
    let first = NaiveDate::from_ymd_opt(2026, 11, 2).unwrap();
    (0..60).rev().fold(file.to_owned(), |file, offset| {
        file.replace(
            &format!(":{}T", (first + Days::new(offset)).format("%Y%m%d")),
            &format!(":{}T", day(offset).format("%Y%m%d")),
        )
    })
}

fn moment(offset: u64, clock: &str) -> Value {
    json!({"dateTime": format!("{}T{clock}:00", day(offset)), "timeZone": ZONE})
}

pub fn lunch(place: &str) -> Value {
    json!({
        "subject": "Lunch",
        "start": moment(0, "12:00"),
        "end": moment(0, "13:00"),
        "isAllDay": false,
        "location": {"displayName": place},
    })
}

/// Six weekly standups on Mondays, the second deleted and the fourth moved to
/// the afternoon with a text of its own.
async fn with_series() -> (Outlook, Desk) {
    let server = Outlook::start();
    server.mailbox().write(
        SERIES,
        json!({
            "subject": "Standup",
            "start": moment(0, "09:30"),
            "end": moment(0, "09:45"),
            "isAllDay": false,
            "isReminderOn": true,
            "reminderMinutesBeforeStart": 10,
            "location": {"displayName": "Room 1"},
            "recurrence": {
                "pattern": {
                    "type": "weekly",
                    "interval": 1,
                    "month": 0,
                    "dayOfMonth": 0,
                    "daysOfWeek": ["monday"],
                    "firstDayOfWeek": "sunday",
                    "index": "first",
                },
                "range": {
                    "type": "numbered",
                    "startDate": day(0),
                    "endDate": "0001-01-01",
                    "recurrenceTimeZone": ZONE,
                    "numberOfOccurrences": 6,
                },
            },
        }),
    );
    server
        .mailbox()
        .deleted
        .push(format!("{SERIES}.{}", day(7)));
    let desk = Desk::with(&[("ada", (&server).into())]).await;
    let fourth = desk.event(on(21, "0930"));
    desk.save(&fourth, Scope::One, |new| {
        new.title = "Retro".into();
        new.start = on(21, "1400");
        new.end = on(21, "1500");
    })
    .await
    .unwrap();
    let own = format!("{SERIES}.{}", day(21));
    server.mailbox().exceptions.get_mut(&own).unwrap()["body"] =
        json!({"contentType": "html", "content": "<p>Bring cake</p>"});
    server.mailbox().changes.clear();
    (server, desk)
}

fn starts(desk: &Desk) -> Vec<(i64, String)> {
    desk.events()
        .into_iter()
        .map(|event| (event.start, event.title))
        .collect()
}

fn expected(events: &[(u64, &str, &str)]) -> Vec<(i64, String)> {
    events
        .iter()
        .map(|(offset, clock, title)| (on(*offset, clock), (*title).to_owned()))
        .collect()
}

#[tokio::test]
async fn new_events_are_written_in_a_zone_outlook_knows() {
    let server = Outlook::start();
    let desk = Desk::with(&[("ada", (&server).into())]).await;
    let mut lunch = new_event(&desk.calendar("Calendar"), "Lunch", on(1, "1200"));
    lunch.repeat = Repeat::Weekly;
    lunch.reminder = Some(0);
    let id = writes::create(&desk.hub, lunch).await.unwrap();
    let shown = desk.event(on(1, "1200"));
    assert_eq!(shown.id, id);
    assert_eq!((shown.repeat, shown.reminder), (Repeat::Weekly, Some(0)));
    let sent = &server.mailbox().changes[0].2;
    let here = time::local_zone().unwrap();
    assert_eq!(
        sent["start"]["timeZone"].as_str(),
        time::zones::windows(&here)
    );
    assert_eq!(sent["recurrence"]["range"]["type"], "noEnd");
}

#[tokio::test]
async fn only_what_changed_is_sent() {
    let (server, desk) = with_series().await;
    let shown = desk.event(on(14, "0930"));
    desk.save(&shown, Scope::One, |new| {
        new.location = Some("Room 2".into())
    })
    .await
    .unwrap();
    desk.save(&desk.event(on(28, "0930")), Scope::All, |new| {
        new.reminder = None;
    })
    .await
    .unwrap();
    assert_eq!(
        server.mailbox().changes,
        [
            (
                "PATCH".to_owned(),
                format!("{SERIES}.{}", day(14)),
                json!({"location": {"displayName": "Room 2"}}),
            ),
            (
                "PATCH".to_owned(),
                SERIES.to_owned(),
                json!({"isReminderOn": false}),
            ),
        ]
    );
}

#[tokio::test]
async fn a_series_that_moves_keeps_its_changed_and_deleted_occurrences() {
    let (server, desk) = with_series().await;
    let shown = desk.event(on(14, "0930"));
    assert_eq!(shown.repeat, Repeat::Custom);
    let moved = desk
        .save(&shown, Scope::All, |new| {
            new.start = on(15, "1000");
            new.end = on(15, "1015");
        })
        .await
        .unwrap();
    assert_eq!(moved.start, on(15, "1000"));
    assert_eq!(
        starts(&desk),
        expected(&[
            (1, "1000", "Standup"),
            (15, "1000", "Standup"),
            (22, "1430", "Retro"),
            (29, "1000", "Standup"),
            (36, "1000", "Standup"),
        ])
    );
    let own = format!("{SERIES}.{}", day(22));
    assert_eq!(
        server.mailbox().exceptions[&own]["body"]["content"],
        "<p>Bring cake</p>"
    );
}

#[tokio::test]
async fn an_event_changed_in_outlook_meanwhile_is_not_overwritten() {
    let (server, desk) = with_series().await;
    let shown = desk.event(on(14, "0930"));
    server.mailbox().meanwhile = Some(Box::new(|mailbox| {
        mailbox.write(SERIES, json!({"categories": ["Everyone"]}));
    }));
    let saved = desk
        .save(&shown, Scope::All, |new| new.title = "Daily".into())
        .await
        .unwrap();
    assert_eq!(server.mailbox().events[SERIES]["categories"][0], "Everyone");
    server.mailbox().meanwhile = Some(Box::new(|mailbox| {
        mailbox.write(SERIES, json!({"subject": "Sync"}));
    }));
    let late = desk
        .save(&saved, Scope::All, |new| new.title = "Weekly".into())
        .await;
    assert!(matches!(refusal(late), Error::Changed(_)));
    assert_eq!(desk.event(shown.start).title, "Sync");
}

#[tokio::test]
async fn deleting_one_occurrence_or_the_whole_series() {
    let (server, desk) = with_series().await;
    desk.delete(&desk.event(on(14, "0930")), Scope::One)
        .await
        .unwrap();
    assert_eq!(server.mailbox().deleted.len(), 2);
    assert_eq!(desk.events().len(), 4);
    desk.delete(&desk.event(on(28, "0930")), Scope::All)
        .await
        .unwrap();
    assert!(server.mailbox().events.is_empty());
    assert!(desk.events().is_empty());
}

#[tokio::test]
async fn an_occurrence_cannot_pass_the_next_one() {
    let (server, desk) = with_series().await;
    server.mailbox().refuses_with = Some((400, "ErrorOccurrenceCrossingBoundary"));
    let shown = desk.event(on(14, "0930"));
    let refused = desk
        .save(&shown, Scope::One, |new| {
            new.start += 14 * 24 * 60 * ONE_MINUTE;
            new.end += 14 * 24 * 60 * ONE_MINUTE;
        })
        .await;
    assert!(matches!(refusal(refused), Error::Crossing(_)));
    assert_eq!(desk.event(shown.start), shown);
}

#[tokio::test]
async fn whole_days_stay_whole_days() {
    let server = Outlook::start();
    let desk = Desk::with(&[("ada", (&server).into())]).await;
    let mut trip = new_event(&desk.calendar("Calendar"), "Trip", on(4, "0900"));
    trip.all_day = true;
    trip.repeat = Repeat::Weekly;
    writes::create(&desk.hub, trip).await.unwrap();
    let midnight = |offset| time::midnight(day(offset)).timestamp_millis();
    let second = desk.event(midnight(11));
    assert_eq!((second.all_day, second.end), (true, midnight(12)));
    let longer = desk
        .save(&second, Scope::One, |new| new.end = midnight(13))
        .await
        .unwrap();
    let days = |event: &luft_calendar::types::Event| (event.start, event.end);
    assert_eq!(days(&longer), (midnight(11), midnight(13)));
    desk.save(&longer, Scope::All, |new| {
        new.start = midnight(12);
        new.end = midnight(14);
    })
    .await
    .unwrap();
    let moved: Vec<_> = desk.events().iter().take(3).map(days).collect();
    assert_eq!(
        moved,
        [
            (midnight(5), midnight(6)),
            (midnight(12), midnight(14)),
            (midnight(19), midnight(20)),
        ]
    );
}

#[tokio::test]
async fn a_series_can_stop_repeating() {
    let (server, desk) = with_series().await;
    let shown = desk.event(on(21, "1400"));
    desk.save(&shown, Scope::All, |new| new.repeat = Repeat::Never)
        .await
        .unwrap();
    assert_eq!(starts(&desk), expected(&[(21, "1400", "Retro")]));
    assert_eq!(
        server.mailbox().events[SERIES]["body"]["content"],
        "<p>Bring cake</p>"
    );
}
