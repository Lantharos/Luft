use luft_i18n::Localizer;

use crate::{App, run};

#[path = "../../../system/disks/adler/backend.rs"]
mod backend;

pub fn main() -> Result<(), adler::shell::Error> {
    static CATALOGS: &[&Localizer] = &[&backend::DISKS];
    run(
        App {
            slug: "disks",
            title: "Disks".into(),
            catalogs: CATALOGS,
        },
        (980, 640),
        adler::shell::interface!("disks"),
        backend::arguments(),
        backend::start,
        backend::activate,
    )
}
