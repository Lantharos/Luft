use luft_calendar::types::{Repeat, Scope};

use super::{Desk, ONE_MINUTE, at, new_event, refusal};
use crate::bus::Error;
use crate::ics::time;
use crate::model::ids;
use crate::writes;

const DAY: i64 = 24 * 60 * ONE_MINUTE;

/// A day far enough ahead that nothing the clock says now is in the way.
fn ahead(wall: &str) -> i64 {
    at(&format!("20360305T{wall}"))
}

fn waiting(desk: &Desk) -> Vec<(String, i64)> {
    let alerts = desk.hub.alerts.waiting();
    alerts
        .into_iter()
        .map(|alert| (alert.title, alert.start))
        .collect()
}

#[tokio::test]
async fn an_alert_rings_once_and_waits_until_it_is_shown() {
    let desk = Desk::with(&[]).await;
    let mut lunch = new_event(ids::LOCAL, "Lunch", ahead("120000"));
    lunch.reminder = Some(10);
    let id = writes::create(&desk.hub, lunch).await.unwrap();

    desk.hub.ring(ahead("060000"));
    assert_eq!(desk.hub.ring(ahead("113000")), ahead("115000"));
    assert!(waiting(&desk).is_empty());
    desk.hub.ring(ahead("115000"));
    let lunch = [("Lunch".to_owned(), ahead("120000"))];
    assert_eq!(waiting(&desk), lunch);

    let again = desk.restarted();
    assert_eq!(waiting(&again), lunch);
    again.hub.alerts.shown(&id);
    again.hub.ring(ahead("115100"));
    assert!(waiting(&again).is_empty());
}

#[tokio::test]
async fn what_was_missed_rings_later_while_it_still_matters() {
    let desk = Desk::with(&[]).await;
    let mut lunch = new_event(ids::LOCAL, "Lunch", ahead("120000"));
    lunch.reminder = Some(10);
    let mut medicine = new_event(ids::LOCAL, "Take medicine", ahead("120000"));
    medicine.end = medicine.start;
    medicine.reminder = Some(0);
    medicine.repeat = Repeat::Daily;
    for event in [lunch, medicine] {
        writes::create(&desk.hub, event).await.unwrap();
    }
    desk.hub.ring(ahead("110000"));

    let again = desk.restarted();
    again.hub.ring(ahead("130000") + 2 * DAY);
    let latest = ahead("120000") + 2 * DAY;
    assert_eq!(waiting(&again), [("Take medicine".to_owned(), latest)]);
}

#[tokio::test]
async fn a_snoozed_alert_rings_again_unless_its_event_moved() {
    let desk = Desk::with(&[]).await;
    let mut call = new_event(ids::LOCAL, "Call Mum", ahead("170000"));
    call.end = call.start;
    call.reminder = Some(0);
    let id = writes::create(&desk.hub, call).await.unwrap();
    desk.hub.ring(ahead("170000"));
    desk.hub.alerts.shown(&id);
    desk.hub.snooze(&id, 10, ahead("170100"));

    let again = desk.restarted();
    assert_eq!(again.hub.ring(ahead("170500")), ahead("171100"));
    again.hub.ring(ahead("171100"));
    assert_eq!(waiting(&again).len(), 1);
    again.hub.alerts.shown(&id);

    again.hub.snooze(&id, 10, ahead("171200"));
    let call = again.event(ahead("170000"));
    again
        .save(&call, Scope::All, |new| {
            new.start += DAY;
            new.end += DAY;
        })
        .await
        .unwrap();
    again.hub.ring(ahead("173000"));
    assert!(waiting(&again).is_empty());
}

#[tokio::test]
async fn an_all_day_event_can_ring_in_the_morning_and_repeat_by_a_rule() {
    let desk = Desk::with(&[]).await;
    let monday = time::midnight("2036-03-03".parse().unwrap()).timestamp_millis();
    let mut bins = new_event(ids::LOCAL, "Bins", monday);
    bins.all_day = true;
    bins.reminder = Some(-9 * 60);
    bins.repeat = Repeat::Custom;
    assert!(matches!(
        refusal(writes::create(&desk.hub, bins.clone()).await),
        Error::Unreadable(_)
    ));
    bins.rule = Some("FREQ=WEEKLY;BYDAY=MO,TH".to_owned());
    writes::create(&desk.hub, bins).await.unwrap();

    let mut stretch = new_event(ids::LOCAL, "Stretch", ahead("230000"));
    stretch.repeat = Repeat::Custom;
    stretch.rule = Some("FREQ=DAILY;UNTIL=20360307".to_owned());
    writes::create(&desk.hub, stretch).await.unwrap();
    let stretches = desk.events();
    let stretches = stretches.iter().filter(|event| event.title == "Stretch");
    assert_eq!(stretches.count(), 3);

    let events = desk.hub.state().events(monday, monday + 7 * DAY);
    let events: Vec<_> = events.iter().filter(|event| event.all_day).collect();
    let nine = 9 * 60 * ONE_MINUTE;
    let alerts: Vec<i64> = events
        .iter()
        .map(|event| event.alerts[0] - monday)
        .collect();
    assert_eq!(alerts, [nine, 3 * DAY + nine]);
    assert_eq!(
        (events[0].repeat, events[0].reminder),
        (Repeat::Custom, Some(-540))
    );
}
