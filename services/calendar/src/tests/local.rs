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
async fn an_added_calendar_outlasts_a_restart_with_its_events() {
    let desk = Desk::with(&[]).await;
    let climbing = desk
        .hub
        .add_local("Climbing", "#30a46c".to_owned())
        .unwrap();
    let bouldering = new_event(&climbing, "Bouldering", at("20261103T180000"));
    writes::create(&desk.hub, bouldering).await.unwrap();
    let walk = new_event(ids::LOCAL, "Walk", at("20261102T180000"));
    writes::create(&desk.hub, walk).await.unwrap();
    let walk = desk.event(at("20261102T180000"));
    desk.save(&walk, Scope::All, |new| new.calendar_id = climbing.clone())
        .await
        .unwrap();

    let again = desk.restarted();
    let info = again.hub.state().infos().pop().unwrap();
    assert_eq!(
        (info.id.as_str(), info.title.as_str()),
        (&*climbing, "Climbing")
    );
    let events: Vec<(String, String)> = again
        .events()
        .into_iter()
        .map(|event| (event.calendar_id, event.title))
        .collect();
    assert_eq!(
        events,
        ["Walk", "Bouldering"].map(|title| (climbing.clone(), title.to_owned()))
    );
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

#[tokio::test]
async fn events_that_cannot_be_read_are_never_written_over() {
    let desk = Desk::with(&[]).await;
    let lunch = new_event(ids::LOCAL, "Lunch", at("20261102T120000"));
    writes::create(&desk.hub, lunch.clone()).await.unwrap();
    let file = desk.hub.paths.kept(ids::LOCAL);
    let whole = std::fs::read(&file).unwrap();
    let torn = &whole[..whole.len() / 2];
    std::fs::write(&file, torn).unwrap();

    let again = desk.restarted();
    let refused = writes::create(&again.hub, lunch).await;
    assert!(matches!(refusal(refused), Error::ReadOnly(_)));
    assert!(again.hub.state().infos()[0].problem.is_some());
    assert_eq!(std::fs::read(&file).unwrap(), torn);
}
