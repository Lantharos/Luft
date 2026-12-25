mod bridge;
mod camera;
mod handwriting;
mod library;
mod processing;
mod recording;
mod state;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{LazyLock, OnceLock};

use luft_app::{Backdrop, Events, GlassWindow};
use sabine::{AppEvent, SabineProcessHandle, SabineWindow, WindowVisibility};

pub const APP_ID: &str = "com.lantharos.heft";

const WINDOW: GlassWindow = GlassWindow {
    title: "Heft",
    size: (1280, 820),
    min_size: (560, 480),
    sidebar_width: 280,
    single_instance: Some(APP_ID),
    backdrop: Backdrop::WINDOW,
};

const PRESENT: AppEvent<()> = AppEvent::new("window.present");

pub static EVENTS: LazyLock<Events> = LazyLock::new(Events::default);
static PROCESS: OnceLock<SabineProcessHandle> = OnceLock::new();
static SHOWN: AtomicBool = AtomicBool::new(false);

fn launch_activation_token() -> Option<String> {
    luft_app::launch::TOKEN_VARIABLES
        .into_iter()
        .find_map(|name| std::env::var(name).ok())
        .filter(|token| !token.trim().is_empty())
}

fn visibility_changed(visibility: WindowVisibility) {
    if visibility.visible {
        SHOWN.store(true, Ordering::Relaxed);
        return;
    }
    let closed = SHOWN.load(Ordering::Relaxed) && !EVENTS.emit(PRESENT, ());
    if closed
        && !recording::active()
        && let Some(process) = PROCESS.get()
    {
        process.quit();
    }
}

fn window(window: SabineWindow) -> SabineWindow {
    bridge::register(luft_app::page_closes(WINDOW.apply(window), &EVENTS))
        .bridge_event(&PRESENT)
        .background()
        .on_launched(|process| {
            process.present(launch_activation_token());
            let _ = PROCESS.set(process);
        })
        .on_visibility_changed(visibility_changed)
}

pub fn run_app() -> ! {
    luft_app::run(&EVENTS, window, |events| {
        library::backups::start();
        luft_app::spawn(handwriting::watch(events.clone()));
        processing::watch(&events);
    })
}
