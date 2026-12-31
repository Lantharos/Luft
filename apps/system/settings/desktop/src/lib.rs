mod app;
mod gsettings;
mod panels;
mod parse;

use luft_app::{Backdrop, Events, GlassWindow};
use luft_i18n::{Localizer, localizer, t};
use sabine::SabineWindow;

use gsettings::Watcher;
pub use luft_calendar::{client as calendars, types::CalendarChange};
pub use luft_joining as joining;
pub use panels::{
    CHECK_GRAPHICS_ARGUMENT, Confinement, app_sounds, check_graphics, confinement, effects, erase,
};
pub use panels::{
    Meters, SoundDirection, UpdateCheck, UpdateOffer, about, brightness, datetime, hardware, pen,
    power, protection, security, users,
};
pub use panels::{
    app_permissions, choose_picture, lock_picture, login, password, post, rename_user, themes,
    traffic,
};
pub use panels::{
    bluetooth, dictation, extensions, layouts, methods, online, printers, shortcuts, sign_in,
};

pub use panels::{cursors, fonts, wallpaper};

pub static L10N: Localizer = localizer!("locales", ["desktop"]);

pub fn run() {
    let given = |wanted: &str| std::env::args().any(|argument| argument == wanted);
    if given(CHECK_GRAPHICS_ARGUMENT) {
        check_graphics();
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
        size: (1060, 720),
        min_size: (760, 520),
        sidebar_width: 280,
        single_instance: Some(if luft_policy::kiosk_unlocked(uzers::get_current_uid()) {
            "com.lantharos.settings.administrator"
        } else {
            "com.lantharos.settings"
        }),
        backdrop: Backdrop::WINDOW,
    };
    let window = app::register(glass.apply(window), events, watcher);
    panels::register(window, events)
}
