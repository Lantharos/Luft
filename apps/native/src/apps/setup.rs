use luft_i18n::{Localizer, t};

use crate::{App, run};

#[path = "../../../system/setup/adler/backend.rs"]
mod backend;

pub fn main() -> Result<(), adler::Error> {
    static CATALOGS: &[&Localizer] = &[&backend::SETUP];
    run(
        App {
            slug: "setup",
            title: t!(backend::SETUP, "setup-window-title"),
            catalogs: CATALOGS,
        },
        (860, 600),
        adler::interface!("setup"),
        std::env::args().skip(1).collect(),
        backend::start,
        |_, _| {},
    )
}
