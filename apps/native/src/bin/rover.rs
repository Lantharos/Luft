use luft_native::{Sender, run};

#[path = "../../../system/rover/adler/backend.rs"]
mod backend;

fn main() -> Result<(), adler::Error> {
    run("Rover", adler::interface!("rover"), backend::start)
}

mod l10n {
    pub static L10N: luft_i18n::Localizer =
        luft_i18n::localizer!("../system/rover/desktop/locales", ["desktop"]);
}
