use luft_calendar::types::{Repeat, Scope};

use super::{Desk, ONE_MINUTE, at, new_event, refusal};
use crate::bus::Error;
use crate::model::ids;
use crate::writes;

#[tokio::test]
async fn events_on_this_computer_outlast_a_restart() {
    let desk = Desk::with(&[]).await;
    let mut walk = new_event(ids::LOCAL, "Walk", at("20261102T180000"));
    walk.repeat = Repeat::Daily;
    walk.reminder = Some(10);
    let id = writes::create(&desk.hub, walk).await.unwrap();
    let first = desk.event(at("20261102T180000"));
    assert_eq!(first.id, id);
    assert_eq!((first.repeat, first.reminder), (Repeat::Daily, Some(10)));

    let second = desk.event(at("20261103T180000"));
    let moved = desk
        .save(&second, Scope::One, |new| {
            new.start += 60 * ONE_MINUTE;
            new.end += 60 * ONE_MINUTE;
        })
        .await
        .unwrap();
    assert_eq!(moved.start, at("20261103T190000"));
    desk.delete(&desk.event(at("20261104T180000")), Scope::One)
        .await
        .unwrap();

    let starts: Vec<i64> = desk
        .restarted()
        .events()
        .iter()
        .take(3)
        .map(|event| event.start)
        .collect();
    assert_eq!(
        starts,
        ["20261102T180000", "20261103T190000", "20261105T180000"].map(at)
    );

    desk.delete(&moved, Scope::All).await.unwrap();
    assert!(desk.restarted().events().is_empty());
}

#[tokio::test]
async fn an_event_that_looks_different_by_now_is_left_alone() {
    let desk = Desk::with(&[]).await;
    writes::create(
        &desk.hub,
        new_event(ids::LOCAL, "Lunch", at("20261102T120000")),
    )
    .await
    .unwrap();
    let opened = desk.event(at("20261102T120000"));
    let saved = desk
        .save(&opened, Scope::All, |new| {
            new.title = "Lunch with Ada".into()
        })
        .await
        .unwrap();
    let late = desk
        .save(&opened, Scope::All, |new| new.title = "Dinner".into())
        .await;
    assert!(matches!(refusal(late), Error::Changed(_)));
    assert_eq!(desk.event(opened.start).title, "Lunch with Ada");
    desk.delete(&saved, Scope::All).await.unwrap();
    assert!(matches!(
        refusal(desk.delete(&saved, Scope::All).await),
        Error::Gone(_)
    ));
}
