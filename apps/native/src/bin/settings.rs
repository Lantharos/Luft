use luft_i18n::{Localizer, localizer, t};
use luft_native::{Sender, run};

#[path = "../../../system/settings/adler/backend.rs"]
mod backend;

static SETTINGS: Localizer = localizer!(
    "../system/settings/locales",
    [
        "settings",
        "connections",
        "devices",
        "personalization",
        "protection",
        "system"
    ]
);
static PAGES: Localizer = localizer!("../../packages/web/settings-pages/locales", ["pages"]);
static ORGANIZATION: Localizer =
    localizer!("../../packages/web/organization/locales", ["organization"]);

fn main() -> Result<(), adler::Error> {
    if std::env::args().any(|argument| argument == settings_lib::CHECK_GRAPHICS_ARGUMENT) {
        settings_lib::check_graphics();
        return Ok(());
    }
    static CATALOGS: &[&Localizer] = &[&SETTINGS, &PAGES, &ORGANIZATION];
    run(
        luft_native::App {
            slug: "settings",
            title: t!(settings_lib::L10N, "desktop-app-name"),
            catalogs: CATALOGS,
        },
        (1060, 720),
        adler::interface!("settings"),
        backend::arguments(),
        backend::start,
        backend::activate,
    )
}
