use std::ffi::OsStr;

use adler::AppFuture;
use gio::glib::MainContext;
use luft_i18n::{Localizer, localizer};
use rover_lib::ChooserConfig;

#[path = "../../../system/rover/adler/backend/mod.rs"]
mod backend;

static L10N: Localizer = localizer!("../system/rover/desktop/locales", ["desktop"]);
static ROVER: Localizer = localizer!("../system/rover/locales", ["rover", "dialogs"]);

pub fn main() -> adler::Result {
    let command = std::env::args_os().nth(1);
    match command.as_deref().and_then(OsStr::to_str) {
        Some(rover_lib::HOLD_FILE) => rover_lib::hold_file()?,
        Some(rover_lib::HOLD_VAULT) => rover_lib::hold_vault()?,
        Some("--file-manager-bus") => rover_lib::run_file_manager_bus()?,
        Some("--install-file-manager-bus") => rover_lib::install_file_manager_bus()?,
        Some("--portal-backend") => rover_lib::run_portal_backend()?,
        Some("--install-file-chooser-portal") => rover_lib::install_file_chooser_portal()?,
        Some("--chooser") => chooser()?,
        _ if !rover_lib::browsing_refused() => rover()?,
        _ => {}
    }
    Ok(())
}

fn rover() -> Result<(), adler::shell::Error> {
    follow_sorting();
    rover_lib::claim_activation();
    adler::app!("rover")
        .plugin(crate::luft)
        .plugin(backend::rover)
        .executor(|app| MainContext::new().block_on(app))
        .run()
}

/// Picks files for another app, which says over standard input what it wants and for which window.
fn chooser() -> adler::Result {
    follow_sorting();
    let (config, parent): (ChooserConfig, String) =
        serde_json::from_reader(std::io::stdin().lock())?;
    let app = adler::app!("chooser");
    let app = if config.title.is_empty() {
        app
    } else {
        app.title(config.title.clone())
    };
    app.plugin(crate::luft)
        .plugin(backend::chooser(config))
        .dialog_of(parent)
        .executor(|app: AppFuture| MainContext::default().block_on(app))
        .run()?;
    Ok(())
}

/// Has files sorted by name the way the person's language does.
fn follow_sorting() {
    for category in [libc::LC_CTYPE, libc::LC_COLLATE] {
        unsafe { libc::setlocale(category, c"".as_ptr()) };
    }
}
