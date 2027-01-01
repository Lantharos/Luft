use luft_i18n::Localizer;

use crate::{App, run};

#[path = "../../../system/disks/adler/backend.rs"]
mod backend;

pub fn main() -> Result<(), adler::Error> {
    static CATALOGS: &[&Localizer] = &[&backend::DISKS];
    run(
        App {
            slug: "disks",
            title: "Disks".into(),
            catalogs: CATALOGS,
        },
        (1080, 740),
        adler::interface!("disks"),
        backend::arguments(),
        backend::start,
        backend::activate,
    )
}
