use luft_i18n::{Localizer, t};

use crate::{App, run};

#[path = "../../../system/terminal/adler/backend.rs"]
mod backend;

pub fn main() -> Result<(), adler::shell::Error> {
    static CATALOGS: &[&Localizer] = &[&backend::TERMINAL];
    run(
        App {
            slug: "terminal",
            title: t!(backend::TERMINAL, "terminal-desktop-app-name"),
            catalogs: CATALOGS,
        },
        (960, 620),
        adler::shell::interface!("terminal"),
        backend::arguments(),
        backend::start,
        backend::activate,
    )
}
