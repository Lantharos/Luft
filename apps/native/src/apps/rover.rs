use luft_i18n::{Localizer, localizer};

use crate::{App, run, run_window};

#[path = "../../../system/rover/adler/backend.rs"]
mod backend;

static L10N: Localizer = localizer!("../system/rover/desktop/locales", ["desktop"]);

pub fn main() -> Result<(), adler::shell::Error> {
    static ROVER: Localizer = localizer!("../system/rover/locales", ["rover", "dialogs"]);
    static CATALOGS: &[&Localizer] = &[&ROVER, &L10N];
    let app = App {
        slug: "rover",
        title: "Rover".into(),
        catalogs: CATALOGS,
    };
    let command = std::env::args_os().nth(1);
    match command.as_deref().and_then(std::ffi::OsStr::to_str) {
        Some(rover_lib::HOLD_FILE) => rover_lib::hold_file()?,
        Some(rover_lib::HOLD_VAULT) => rover_lib::hold_vault()?,
        Some("--file-manager-bus") => rover_lib::run_file_manager_bus()?,
        Some("--install-file-manager-bus") => rover_lib::install_file_manager_bus()?,
        Some("--portal-backend") => rover_lib::run_portal_backend()?,
        Some("--install-file-chooser-portal") => rover_lib::install_file_chooser_portal()?,
        Some("--chooser") => {
            let (config, parent): (rover_lib::ChooserConfig, String) =
                serde_json::from_reader(std::io::stdin().lock())?;
            let title = if config.title.is_empty() {
                "Rover".into()
            } else {
                config.title.clone()
            };
            run_window(
                app,
                Some((title, parent)),
                (1036, 672),
                adler::shell::interface!("chooser"),
                move |out| backend::chooser::start(config, out),
            )?;
        }
        _ if !rover_lib::browsing_refused() => {
            rover_lib::claim_activation();
            run(
                app,
                (1200, 840),
                adler::shell::interface!("rover"),
                backend::arguments(),
                backend::start,
                backend::activate,
            )?;
        }
        _ => {}
    }
    Ok(())
}
