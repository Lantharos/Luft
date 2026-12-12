mod app;
mod gsettings;
mod panels;
mod parse;

use luft_app::{Backdrop, Events, GlassWindow};
use luft_i18n::{Localizer, localizer, t};
use sabine::SabineWindow;

use gsettings::Watcher;

pub static L10N: Localizer = localizer!("locales", ["desktop"]);

pub fn run() {
    let given = |wanted: &str| std::env::args().any(|argument| argument == wanted);
    if given(panels::CHECK_GRAPHICS_ARGUMENT) {
        panels::check_graphics();
    } else {
        run_app();
    }
}

fn run_app() -> ! {
    gsettings::follow_time_locale();
    let events = Events::default();
    let watcher = Watcher::start();
    luft_app::run(
        &events,
        |window| build_window(window, &events, &watcher),
        |_| {},
    )
}

fn build_window(window: SabineWindow, events: &Events, watcher: &Watcher) -> SabineWindow {
    let title = t!(L10N, "desktop-app-name");
    let glass = GlassWindow {
        title: &title,
        size: (1120, 800),
        min_size: (760, 520),
        sidebar_width: 280,
        single_instance: Some("com.lantharos.settings"),
        backdrop: Backdrop::WINDOW,
    };
    let window = app::register(glass.apply(window).max_size(1120, 800).screen_share(0.7, 0.8), events, watcher);
    panels::register(window, events)
}
