mod bridge;
mod desktop;
mod events;
mod l10n;
mod launch;
mod pty;
mod settings;
mod shell;
mod state;

use l10n::L10N;
use luft_app::{Backdrop, GlassWindow, whole_window_regions};
use luft_i18n::t;
use sabine::SabineWindow;
use state::State;

const APP_ID: &str = "com.lantharos.terminal";

pub fn run_app() -> ! {
    let state = State::new();
    luft_app::run(&state.events, |window| build_window(window, &state), |_| {})
}

fn build_window(window: SabineWindow, state: &State) -> SabineWindow {
    let title = t!(L10N, "terminal-desktop-app-name");
    let glass = GlassWindow {
        title: &title,
        size: (960, 620),
        min_size: (420, 260),
        sidebar_width: 0,
        single_instance: Some(APP_ID),
        backdrop: Backdrop::WINDOW,
    };
    let window = glass
        .apply(window)
        .regions(whole_window_regions(state.settings.read().translucent));
    bridge::register(window, state)
}
