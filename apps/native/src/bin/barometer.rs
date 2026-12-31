use luft_i18n::{Localizer, localizer};
use luft_native::{App, Sender, run_independent};

static BAROMETER: Localizer = localizer!("../system/barometer/locales", ["barometer"]);

fn main() -> Result<(), adler::Error> {
    run_independent(
        App { slug: "barometer", title: "Barometer".into(), catalogs: &[&BAROMETER] },
        None,
        (1080, 740),
        adler::interface!("barometer"),
        |_: Sender| |_: &str, _: &str| {},
    )
}
