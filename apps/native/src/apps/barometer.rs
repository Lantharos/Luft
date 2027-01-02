use luft_i18n::Localizer;

use crate::{App, run};

#[path = "../../../system/barometer/adler/backend.rs"]
mod backend;

pub fn main() -> Result<(), adler::shell::Error> {
    static CATALOGS: &[&Localizer] = &[&backend::BAROMETER];
    run(
        App {
            slug: "barometer",
            title: "Barometer".into(),
            catalogs: CATALOGS,
        },
        (1080, 740),
        adler::shell::interface!("barometer"),
        backend::arguments(),
        backend::start,
        backend::activate,
    )
}
