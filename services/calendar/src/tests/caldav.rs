use luft_calendar::types::{Access, Event, Repeat, Scope};

use super::servers::Caldav;
use super::{Desk, ONE_MINUTE, at, new_event, refusal};
use crate::bus::Error;
use crate::{sync, writes};

const STANDUP: &str = "/ada/work/standup.ics";
const WEEKLY: &str = "BEGIN:VCALENDAR\r
VERSION:2.0\r
BEGIN:VEVENT\r
UID:standup\r
SUMMARY:Standup\r
DESCRIPTION:Bring news\r
DTSTART;TZID=Europe/Zagreb:20261102T093000\r
DTEND;TZID=Europe/Zagreb:20261102T094500\r
RRULE:FREQ=WEEKLY\r
URL:https://example.com/board\r
END:VEVENT\r
END:VCALENDAR\r
";
const INVITATION: &str = "BEGIN:VCALENDAR\r
VERSION:2.0\r
BEGIN:VEVENT\r
UID:review\r
SUMMARY:Review\r
ORGANIZER:mailto:grace@example.com\r
ATTENDEE:mailto:ada@example.com\r
DTSTART;TZID=Europe/Zagreb:20261102T093000\r
DTEND;TZID=Europe/Zagreb:20261102T094500\r
END:VEVENT\r
END:VCALENDAR\r
";

async fn desk(server: &Caldav) -> Desk {
    Desk::with(&[("ada", server.into())]).await
}

async fn with_standup() -> (Caldav, Desk, Event) {
    let server = Caldav::start();
    server.shelves().write(STANDUP, WEEKLY);
    let desk = desk(&server).await;
    let shown = desk.event(at("20261109T093000"));
    (server, desk, shown)
}

#[tokio::test]
async fn a_new_event_shows_at_once_and_can_be_changed_right_away() {
    let server = Caldav::start();
    let desk = desk(&server).await;
    let mut lunch = new_event(&desk.calendar("/ada/work/"), "Lunch", at("20261102T120000"));
    lunch.repeat = Repeat::Weekly;
    lunch.location = Some("https://meet.example.com/lunch".into());
    writes::create(&desk.hub, lunch).await.unwrap();
    let shown = desk.event(at("20261109T120000"));
    assert_eq!(shown.repeat, Repeat::Weekly);
    assert_eq!(
        shown.join_url.as_deref(),
        Some("https://meet.example.com/lunch")
    );
    desk.save(&shown, Scope::All, |new| new.title = "Long lunch".into())
        .await
        .unwrap();
    desk.settled().await;
    let shelves = server.shelves();
    let (_, text) = shelves.files.values().next().unwrap();
    assert!(text.contains("SUMMARY:Long lunch\r\n"), "{text}");
    assert!(text.contains("BEGIN:VTIMEZONE\r\n"), "{text}");
}

#[tokio::test]
async fn a_change_keeps_what_someone_else_changed_meanwhile() {
    let (server, desk, shown) = with_standup().await;
    server.shelves().meanwhile = Some(Box::new(|shelves| {
        let changed = WEEKLY.replace("Bring news", "Bring cake");
        shelves.write(STANDUP, &changed);
    }));
    desk.save(&shown, Scope::One, |new| {
        new.location = Some("Room 2".into())
    })
    .await
    .unwrap();
    let shelves = server.shelves();
    let text = shelves.text(STANDUP);
    assert_eq!(text.matches("DESCRIPTION:Bring cake\r\n").count(), 2);
    assert_eq!(text.matches("LOCATION:Room 2\r\n").count(), 1);
}

#[tokio::test]
async fn a_change_never_overwrites_one_nobody_was_shown() {
    let (server, desk, shown) = with_standup().await;
    server.shelves().meanwhile = Some(Box::new(|shelves| {
        shelves.write(STANDUP, &WEEKLY.replace("SUMMARY:Standup", "SUMMARY:Sync"));
    }));
    let late = desk
        .save(&shown, Scope::All, |new| new.title = "Daily".into())
        .await;
    assert!(matches!(refusal(late), Error::Changed(_)));
    assert!(server.shelves().text(STANDUP).contains("SUMMARY:Sync\r\n"));
    let fresh = desk.event(shown.start);
    assert_eq!(fresh.title, "Sync");
    desk.save(&fresh, Scope::All, |new| new.title = "Daily".into())
        .await
        .unwrap();
    assert!(server.shelves().text(STANDUP).contains("SUMMARY:Daily\r\n"));
}

#[tokio::test]
async fn an_event_deleted_elsewhere_is_gone_here_too() {
    let (server, desk, shown) = with_standup().await;
    server.shelves().files.clear();
    let late = desk
        .save(&shown, Scope::All, |new| new.title = "Daily".into())
        .await;
    assert!(matches!(refusal(late), Error::Gone(_)));
    assert!(desk.events().is_empty());
    assert!(server.shelves().files.is_empty());
}

#[tokio::test]
async fn deleting_one_occurrence_or_all_of_them() {
    let (server, desk, shown) = with_standup().await;
    desk.delete(&shown, Scope::One).await.unwrap();
    assert!(
        server
            .shelves()
            .text(STANDUP)
            .contains("EXDATE;TZID=Europe/Zagreb:20261109T093000\r\n")
    );
    assert!(desk.events().iter().all(|event| event.start != shown.start));
    let next = desk.event(at("20261116T093000"));
    desk.delete(&next, Scope::All).await.unwrap();
    assert!(server.shelves().files.is_empty());
    assert!(desk.events().is_empty());
}

#[tokio::test]
async fn a_calendar_that_became_read_only_says_so_and_stays_that_way() {
    let (server, desk, shown) = with_standup().await;
    server.shelves().read_only.push("/ada/work/".into());
    let refused = desk
        .save(&shown, Scope::All, |new| new.title = "Daily".into())
        .await;
    assert!(matches!(refusal(refused), Error::ReadOnly(_)));
    let now = desk.event(shown.start);
    assert_eq!((now.title.as_str(), now.access), ("Standup", Access::None));
}

#[tokio::test]
async fn a_refused_change_is_told_apart_from_a_missing_permission() {
    let (server, desk, shown) = with_standup().await;
    server.shelves().refuses_changes = true;
    let refused = desk.delete(&shown, Scope::All).await;
    assert!(matches!(refusal(refused), Error::Refused(_)));
    server.shelves().refuses_everything = true;
    let refused = desk.delete(&shown, Scope::All).await;
    assert!(matches!(refusal(refused), Error::SignIn(_)));
    assert_eq!(desk.event(shown.start).access, Access::Full);
}

#[tokio::test]
async fn nothing_changes_while_the_server_cannot_be_reached() {
    let (server, desk, shown) = with_standup().await;
    let nobody = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let address = format!("http://{}/ada/work/", nobody.local_addr().unwrap());
    drop(nobody);
    if let Some(calendar) = desk.hub.state().get_mut(&shown.calendar_id)
        && let crate::model::Origin::Account { remote, .. } = &mut calendar.known.origin
    {
        *remote = address;
    }
    let offline = desk
        .save(&shown, Scope::All, |new| new.title = "Daily".into())
        .await;
    assert!(matches!(refusal(offline), Error::Offline(_)));
    assert_eq!(desk.event(shown.start), shown);
    assert_eq!(server.shelves().text(STANDUP), WEEKLY);
}

#[tokio::test]
async fn only_the_reminder_of_an_invitation_can_be_changed() {
    let server = Caldav::start();
    server.shelves().write("/ada/work/review.ics", INVITATION);
    let desk = desk(&server).await;
    let shown = desk.event(at("20261102T093000"));
    assert_eq!(shown.access, Access::Reminder);
    let refused = desk
        .save(&shown, Scope::All, |new| new.end += ONE_MINUTE)
        .await;
    assert!(matches!(refusal(refused), Error::ReadOnly(_)));
    let reminded = desk
        .save(&shown, Scope::All, |new| new.reminder = Some(60))
        .await
        .unwrap();
    assert_eq!(reminded.alerts, [shown.start - 60 * ONE_MINUTE]);
}

#[tokio::test]
async fn a_sync_that_began_before_a_change_does_not_undo_it() {
    let (server, desk, shown) = with_standup().await;
    let slow = std::sync::Arc::new(tokio::sync::Notify::new());
    let syncing = {
        let (hub, began) = (desk.hub.clone(), slow.clone());
        tokio::spawn(async move {
            began.notify_one();
            sync::sync_account(&hub, "ada").await
        })
    };
    slow.notified().await;
    desk.save(&shown, Scope::All, |new| new.title = "Daily".into())
        .await
        .unwrap();
    syncing.await.unwrap().unwrap();
    assert_eq!(desk.event(shown.start).title, "Daily");
    assert!(server.shelves().text(STANDUP).contains("SUMMARY:Daily\r\n"));
}

#[tokio::test]
async fn a_sync_says_whether_the_desktop_has_to_look_again() {
    let (server, desk, _) = with_standup().await;
    assert!(!sync::sync_account(&desk.hub, "ada").await.unwrap());
    let renamed = WEEKLY.replace("Standup", "Daily");
    server.shelves().write(STANDUP, &renamed);
    assert!(sync::sync_account(&desk.hub, "ada").await.unwrap());
}
