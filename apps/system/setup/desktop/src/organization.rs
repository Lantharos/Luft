use std::sync::Once;

use luft_app::{Commands, Empty, Events};
use luft_joining::Stick;
use sabine::{AppEvent, SabineWindow};

const STICKS_CHANGED: AppEvent<Option<Stick>> = AppEvent::new("organization.sticksChanged");

static WATCHING: Once = Once::new();

/// Finds the enrollment file on the sticks plugged in now, and from then on says when that
/// changes.
fn found_and_watched(
    events: &Events,
) -> impl Future<Output = Result<Option<Stick>, String>> + use<> {
    WATCHING.call_once(|| {
        let events = events.clone();
        luft_app::spawn(luft_joining::watch(
            move |found| {
                events.emit(STICKS_CHANGED, found);
            },
            std::future::pending::<()>(),
        ));
    });
    luft_joining::on_sticks()
}

pub fn register(window: SabineWindow, events: &Events) -> SabineWindow {
    let events = events.clone();
    window
        .bridge_event(&STICKS_CHANGED)
        .command_async("organization_from_code", luft_joining::from_code)
        .command_async("organization_on_sticks", move |Empty {}| {
            found_and_watched(&events)
        })
        .command_async("organization_current", |Empty {}| luft_joining::current())
}
