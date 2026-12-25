use luft_calendar::types::{Repeat, Scope};
use serde_json::json;

use super::servers::{Caldav, Outlook};
use super::{Desk, ONE_MINUTE, at, refusal};
use crate::bus::Error;
use crate::model::ids;

const LUNCH: &str = "lunch=";
const STANDUP: &str = "/ada/work/standup.ics";
const WEEKLY: &str = "BEGIN:VCALENDAR\r
VERSION:2.0\r
BEGIN:VEVENT\r
UID:standup\r
SUMMARY:Standup\r
DESCRIPTION:Bring news\r
DTSTART;TZID=Europe/Zagreb:20261102T093000\r
DTEND;TZID=Europe/Zagreb:20261102T094500\r
RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3\r
EXDATE;TZID=Europe/Zagreb:20261116T093000\r
END:VEVENT\r
END:VCALENDAR\r
";

fn with_guest() -> String {
    WEEKLY.replace(
        "RRULE",
        "ORGANIZER:mailto:ada@example.com\r\nATTENDEE:mailto:grace@example.com\r\nRRULE",
    )
}

fn starts(desk: &Desk, calendar: &str) -> Vec<i64> {
    desk.events()
        .iter()
        .filter(|event| event.calendar_id == calendar)
        .map(|event| event.start)
        .collect()
}

#[tokio::test]
async fn a_series_moves_with_its_exceptions_and_the_changes_made() {
    let server = Caldav::start();
    server.shelves().write(STANDUP, WEEKLY);
    let desk = Desk::with(&[("ada", (&server).into())]).await;
    let shown = desk.event(at("20261130T093000"));
    let home = desk.calendar("/ada/home/");
    let moved = desk
        .save(&shown, Scope::All, |new| {
            new.calendar_id.clone_from(&home);
            new.start += 30 * ONE_MINUTE;
            new.end += 30 * ONE_MINUTE;
        })
        .await
        .unwrap();
    assert_eq!(moved.repeat, Repeat::Custom);
    assert_eq!(
        starts(&desk, &home),
        ["20261102T100000", "20261130T100000"].map(at)
    );
    assert_eq!(desk.events().len(), 2);
    let shelves = server.shelves();
    let (path, (_, text)) = shelves.files.first_key_value().unwrap();
    assert!(path.starts_with("/ada/home/") && shelves.files.len() == 1);
    assert!(text.contains("DESCRIPTION:Bring news\r\n"));
}

#[tokio::test]
async fn one_occurrence_moves_out_of_its_series() {
    let server = Caldav::start();
    server.shelves().write(STANDUP, WEEKLY);
    let desk = Desk::with(&[("ada", (&server).into())]).await;
    let shown = desk.event(at("20261130T093000"));
    let moved = desk
        .save(&shown, Scope::One, |new| {
            new.calendar_id = ids::LOCAL.into()
        })
        .await
        .unwrap();
    assert_eq!((moved.start, moved.repeat), (shown.start, Repeat::Never));
    assert_eq!(
        starts(&desk, &shown.calendar_id),
        ["20261102T093000"].map(at)
    );
}

#[tokio::test]
async fn an_event_that_cannot_leave_stays_and_is_there_once() {
    let (old, new_one) = (Caldav::start(), Caldav::start());
    old.shelves().write(STANDUP, WEEKLY);
    let accounts = [("ada", (&old).into()), ("grace", (&new_one).into())];
    let desk = Desk::with(&accounts).await;
    old.shelves().refuses_changes = true;
    let shown = desk.event(at("20261102T093000"));
    let target = {
        let state = desk.hub.state();
        let found = state
            .calendars
            .iter()
            .find(|calendar| calendar.account() == Some("grace"));
        found.unwrap().id().to_owned()
    };
    let refused = desk
        .save(&shown, Scope::All, |new| {
            new.calendar_id.clone_from(&target)
        })
        .await;
    assert!(matches!(refusal(refused), Error::Refused(_)));
    assert!(new_one.shelves().files.is_empty());
    assert_eq!(old.shelves().text(STANDUP), WEEKLY);
    assert!(starts(&desk, &target).is_empty());
    assert_eq!(starts(&desk, &shown.calendar_id).len(), 2);
}

#[tokio::test]
async fn an_event_with_guests_only_moves_where_its_server_can_do_it() {
    let server = Caldav::start();
    server.shelves().write(STANDUP, &with_guest());
    let desk = Desk::with(&[("ada", (&server).into())]).await;
    let shown = desk.event(at("20261102T093000"));
    let home = desk.calendar("/ada/home/");
    let here = desk
        .save(&shown, Scope::All, |new| {
            new.calendar_id = ids::LOCAL.into()
        })
        .await;
    assert!(matches!(refusal(here), Error::Unmovable(_)));
    let refused = desk
        .save(&shown, Scope::All, |new| new.calendar_id.clone_from(&home))
        .await;
    assert!(matches!(refusal(refused), Error::Unmovable(_)));
    assert_eq!(server.shelves().text(STANDUP), with_guest());

    server.shelves().moves_files = true;
    let moved = desk
        .save(&shown, Scope::All, |new| {
            new.calendar_id.clone_from(&home);
            new.title = "Daily".into();
        })
        .await
        .unwrap();
    assert_eq!((moved.calendar_id, moved.title), (home, "Daily".to_owned()));
    let shelves = server.shelves();
    assert_eq!(shelves.files.len(), 1);
    assert!(
        shelves
            .text("/ada/home/standup.ics")
            .contains("ATTENDEE:mailto:grace@example.com\r\n")
    );
}

#[tokio::test]
async fn a_series_moves_into_outlook_and_back_out() {
    let (server, outlook) = (Caldav::start(), Outlook::start());
    server
        .shelves()
        .write(STANDUP, &super::outlook::upcoming(WEEKLY));
    let accounts = [("ada", (&server).into()), ("grace", (&outlook).into())];
    let desk = Desk::with(&accounts).await;
    let before: Vec<i64> = desk.events().iter().map(|event| event.start).collect();
    let calendar = desk.calendar("Calendar");
    let moved = desk
        .save(&desk.events()[0], Scope::All, |new| {
            new.calendar_id.clone_from(&calendar);
        })
        .await
        .unwrap();
    assert_eq!(starts(&desk, &calendar), before);
    assert!(server.shelves().files.is_empty());
    desk.save(&moved, Scope::All, |new| {
        new.calendar_id = ids::LOCAL.into()
    })
    .await
    .unwrap();
    assert_eq!(starts(&desk, ids::LOCAL), before);
    assert!(outlook.mailbox().events.is_empty());
}

#[tokio::test]
async fn an_event_changed_in_outlook_while_it_moves_away_stays() {
    let (outlook, server) = (Outlook::start(), Caldav::start());
    outlook
        .mailbox()
        .write(LUNCH, super::outlook::lunch("Room 1"));
    let accounts = [("ada", (&server).into()), ("grace", (&outlook).into())];
    let desk = Desk::with(&accounts).await;
    let home = desk.calendar("/ada/home/");
    let theirs = outlook.clone();
    server.shelves().meanwhile = Some(Box::new(move |_| {
        let changes = json!({"categories": ["Everyone"]});
        theirs.mailbox().write(LUNCH, changes);
    }));
    let moved = desk
        .save(&desk.events()[0], Scope::All, |new| {
            new.calendar_id.clone_from(&home)
        })
        .await;
    assert!(matches!(refusal(moved), Error::Changed(_)));
    assert_eq!(outlook.mailbox().events[LUNCH]["categories"][0], "Everyone");
    assert!(server.shelves().files.is_empty());
}

#[tokio::test]
async fn an_event_with_guests_stays_when_its_series_cannot_go_to_the_new_day() {
    let server = Caldav::start();
    let file = with_guest().replace("INTERVAL=2;COUNT=3", "BYMONTH=11;BYDAY=MO");
    server.shelves().write(STANDUP, &file);
    server.shelves().moves_files = true;
    let desk = Desk::with(&[("ada", (&server).into())]).await;
    let home = desk.calendar("/ada/home/");
    let refused = desk
        .save(&desk.event(at("20261102T093000")), Scope::All, |new| {
            new.calendar_id.clone_from(&home);
            new.start += 24 * 60 * ONE_MINUTE;
            new.end += 24 * 60 * ONE_MINUTE;
        })
        .await;
    assert!(matches!(refusal(refused), Error::FixedRepeat(_)));
    assert_eq!(server.shelves().text(STANDUP), file);
}
