mod placed;
mod requests;

use luft_app::{Appearance, Commands, Empty, Events};
use luft_machines::client;
use luft_machines::types::NewMachine;
use sabine::{CommandError, SabineWindow};
use serde::Serialize;
use specta::Type;

use crate::display::{Displays, Fit};
use crate::machines::{self, host, said};
use placed::Placed;
use requests::{Changing, FitScreen, Id, Named, Show, SnapshotOf, Stop, Watching};

#[derive(Clone, Default)]
pub struct State {
    pub events: Events,
    pub displays: Displays,
}

#[derive(Serialize, Type)]
struct AppState {
    #[serde(flatten)]
    appearance: Appearance,
}

pub fn register(window: SabineWindow, state: &State) -> SabineWindow {
    let window = register_machines(window);
    let window = register_running(window);
    let window = register_snapshots(window);
    register_screens(window, state)
}

fn register_machines(window: SabineWindow) -> SabineWindow {
    window
        .command_async("app_state", |Empty {}| async {
            Ok::<_, String>(AppState {
                appearance: Appearance::current().await,
            })
        })
        .command_async("host", |Empty {}| async {
            Ok::<_, String>(host::host().await)
        })
        .command_async("choose_disc", |Empty {}| host::choose_disc())
        .command_async("machines", |Empty {}| async {
            client::machines().await.map_err(said)
        })
        .command_async("create", |machine: NewMachine| async move {
            client::create(&machine).await.map_err(said)
        })
        .command_async("change", |Changing { id, change }| async move {
            client::change(&id, &change).await.map_err(said)
        })
        .command_async("delete", |Id { id }| async move {
            client::delete(&id).await.map_err(said)
        })
        .command_async("fork", |Named { id, name }| async move {
            client::fork(&id, &name).await.map_err(said)
        })
        .command_async("take_over", |Id { id }| async move {
            client::take_over(&id).await.map_err(said)
        })
        .command_async("watch", |Watching { watching }| async move {
            if watching {
                client::watch().await.map_err(said)
            } else {
                client::unwatch().await.map_err(said)
            }
        })
        .command_async("thumbnail", |Id { id }| async move {
            client::thumbnail(&id)
                .await
                .map(|png| machines::picture(&png))
                .map_err(said)
        })
}

fn register_running(window: SabineWindow) -> SabineWindow {
    window
        .command_async("start", |Id { id }| async move {
            client::start(&id).await.map_err(said)
        })
        .command_async("stop", |Stop { id, force }| async move {
            client::stop(&id, force).await.map_err(said)
        })
        .command_async("restart", |Id { id }| async move {
            client::restart(&id).await.map_err(said)
        })
        .command_async("pause", |Id { id }| async move {
            client::pause(&id).await.map_err(said)
        })
        .command_async("resume", |Id { id }| async move {
            client::resume(&id).await.map_err(said)
        })
        .command_async("sleep", |Id { id }| async move {
            client::sleep(&id).await.map_err(said)
        })
}

fn register_snapshots(window: SabineWindow) -> SabineWindow {
    window
        .command_async("snapshot", |Named { id, name }| async move {
            client::snapshot(&id, &name).await.map_err(said)
        })
        .command_async("restore", |SnapshotOf { id, snapshot }| async move {
            client::restore(&id, &snapshot).await.map_err(said)
        })
        .command_async(
            "delete_snapshot",
            |SnapshotOf { id, snapshot }| async move {
                client::delete_snapshot(&id, &snapshot).await.map_err(said)
            },
        )
        .command_async(
            "snapshot_picture",
            |SnapshotOf { id, snapshot }| async move {
                client::snapshot_picture(&id, &snapshot)
                    .await
                    .map(|png| machines::picture(&png))
                    .map_err(said)
            },
        )
}

fn register_screens(window: SabineWindow, state: &State) -> SabineWindow {
    let (events, displays) = (state.events.clone(), state.displays.clone());
    window
        .bridge_typed_async("show", move |Placed { window, params }: Placed<Show>| {
            let (events, displays) = (events.clone(), displays.clone());
            async move {
                displays
                    .open(
                        events,
                        window,
                        params.surface,
                        params.display,
                        &params.machine,
                    )
                    .await
                    .map_err(CommandError::new)
            }
        })
        .with(
            "fit",
            &state.displays,
            |displays,
             FitScreen {
                 display,
                 width,
                 height,
                 scale,
             }| {
                displays.fit(
                    &display,
                    Fit {
                        width,
                        height,
                        scale,
                    },
                );
                Ok(())
            },
        )
}
