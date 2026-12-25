mod accounts;
mod bridge;
mod events;
mod l10n;
mod mail;
mod protocols;
mod services;
mod state;
mod store;
mod sync;

use luft_app::{Backdrop, GlassWindow};
use sabine::SabineWindow;
use state::MailmanState;

pub const APP_ID: &str = "com.lantharos.mailman";
const BACKGROUND: &str = "--background";

const WINDOW: GlassWindow = GlassWindow {
    title: "Mailman",
    size: (1520, 900),
    min_size: (560, 520),
    sidebar_width: 248,
    single_instance: Some(APP_ID),
    backdrop: Backdrop::WINDOW,
};

fn launch_activation_token() -> Option<String> {
    luft_app::launch::TOKEN_VARIABLES
        .into_iter()
        .find_map(|name| std::env::var(name).ok())
        .filter(|token| !token.trim().is_empty())
}

fn window(window: SabineWindow, state: &MailmanState, opens_window: bool) -> SabineWindow {
    let attached = state.notifier.clone();
    let unfocused = state.notifier.clone();
    let engine = state.engine.clone();
    let watched = state.engine.clone();
    let store = state.store.clone();
    let asking = state.events.clone();
    let window = WINDOW
        .apply(window)
        .background()
        .on_launched(move |process| {
            if opens_window {
                process.present(launch_activation_token());
            }
            attached.attach(process);
        })
        .on_visibility_changed(move |visibility| {
            watched.set_watched(visibility.visible);
            if !visibility.visible {
                unfocused.set_focused(false);
            }
        })
        .on_close_requested(move |_| {
            let writing = store.has_unfinished();
            if writing {
                asking.emit(events::CLOSE_ASKED, ());
            }
            !writing
        })
        .on_quit(move || engine.stop());
    bridge::register(window, state)
}

pub fn run_app() -> ! {
    luft_tls::install();
    let opens_window = !std::env::args().any(|argument| argument == BACKGROUND);
    let state = MailmanState::new();
    let started = state.clone();
    luft_app::run(
        &state.events,
        |sabine| window(sabine, &state, opens_window),
        move |_| started.start(),
    )
}
