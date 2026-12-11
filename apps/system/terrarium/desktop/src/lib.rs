mod bridge;
mod display;
mod events;
mod l10n;
mod machines;

use l10n::L10N;
use luft_app::{Backdrop, GlassWindow};
use luft_i18n::t;

pub fn run() -> ! {
    let state = bridge::State::default();
    let displays = state.displays.clone();
    luft_app::run_with_process(
        &state.events,
        |window| {
            let title = t!(L10N, "terrarium-app-name");
            let window = GlassWindow {
                title: &title,
                size: (1280, 800),
                min_size: (900, 600),
                sidebar_width: 280,
                single_instance: Some("com.lantharos.terrarium"),
                backdrop: Backdrop::WINDOW,
            }
            .apply(window);
            bridge::register(events::declare(window), &state)
        },
        move |events, process| {
            displays.attach(process);
            luft_app::spawn(machines::forward(events));
        },
    )
}
