use luft_i18n::Localizer;

use crate::{App, run};

#[path = "../../../system/terrarium/adler/backend.rs"]
mod backend;

pub fn main() -> Result<(), adler::Error> {
    static CATALOGS: &[&Localizer] = &[&backend::TERRARIUM];
    run(
        App {
            slug: "terrarium",
            title: "Terrarium".into(),
            catalogs: CATALOGS,
        },
        (1120, 640),
        adler::interface!("terrarium"),
        Vec::new(),
        backend::start,
        |_, _| {},
    )
}
