mod app;
mod characters;
mod compose;
mod engine;
mod ibus;
mod l10n;
mod layout;
mod method;
mod paths;
mod sources;

use luft_app::{Backdrop, Events, GlassWindow};
use sabine::SabineWindow;

const GLASS_WINDOW: GlassWindow = GlassWindow {
    title: "Keyboards",
    size: (1180, 780),
    min_size: (900, 600),
    sidebar_width: 260,
    single_instance: Some("com.lantharos.keyboards"),
    backdrop: Backdrop::WINDOW,
};

const SERVE: &str = "--input-methods";
const LIST: &str = "--list-input-methods";

pub fn run() {
    match std::env::args().nth(1).as_deref() {
        Some(SERVE) => {
            if let Err(error) = ibus::serve() {
                eprintln!("Keyboards input methods stopped: {error}");
                std::process::exit(1);
            }
        }
        Some(LIST) => print!("{}", ibus::engines(&method::list())),
        _ => run_app(),
    }
}

fn run_app() -> ! {
    let events = Events::default();
    luft_app::run(&events, build_window, |_| {})
}

fn build_window(window: SabineWindow) -> SabineWindow {
    let window = app::register(GLASS_WINDOW.apply(window));
    method::register(layout::register(window))
}
