mod bridge;
mod desktop;
mod events;
mod files;
mod l10n;
mod launch;
mod state;
mod store;

use luft_app::{Backdrop, GlassWindow};
use state::DraftState;

const GLASS_WINDOW: GlassWindow = GlassWindow {
    title: "Draft",
    size: (1180, 780),
    min_size: (640, 420),
    sidebar_width: 260,
    single_instance: Some("com.lantharos.draft"),
    backdrop: Backdrop::WINDOW,
};

pub fn run_app() -> ! {
    let state = DraftState::new();
    luft_app::run(
        &state.events,
        |window| {
            let window = luft_app::page_closes(GLASS_WINDOW.apply(window), &state.events);
            bridge::register(window, &state)
        },
        |_| {},
    )
}
