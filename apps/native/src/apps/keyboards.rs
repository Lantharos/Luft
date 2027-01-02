use luft_i18n::Localizer;

use crate::{App, run};

#[path = "../../../system/keyboards/adler/backend.rs"]
mod backend;

pub fn main() -> Result<(), adler::shell::Error> {
    static CATALOGS: &[&Localizer] = &[&backend::KEYBOARDS];
    run(
        App {
            slug: "keyboards",
            title: "Keyboards".into(),
            catalogs: CATALOGS,
        },
        (1120, 640),
        adler::shell::interface!("keyboards"),
        backend::arguments(),
        backend::start,
        backend::activate,
    )
}
