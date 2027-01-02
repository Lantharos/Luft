use luft_i18n::t;

#[path = "../../../system/settings/adler/backend/mod.rs"]
mod backend;

pub fn main() -> adler::Result {
    if std::env::args().any(|argument| argument == settings_lib::CHECK_GRAPHICS_ARGUMENT) {
        settings_lib::check_graphics();
        return Ok(());
    }
    adler::app!("settings")
        .title(t!(settings_lib::L10N, "desktop-app-name"))
        .executor(|app| gio::glib::MainContext::new().block_on(app))
        .plugin(crate::luft)
        .plugin(backend::backend)
        .run()
}
