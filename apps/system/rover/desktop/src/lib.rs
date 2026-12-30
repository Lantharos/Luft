mod app;
mod archives;
mod details;
mod encryption;
mod files;
mod history;
mod integration;
mod l10n;
mod locations;
mod search;

use app::events::CLOSE_ASKED;
use app::state::RoverState;
use luft_app::{Backdrop, GlassWindow};
use sabine::SabineWindow;

pub use archives::{ArchiveListing, archive_listing, is_archive, offer_app, unpack_archive};
pub use details::inspect::{
    details::{FileDetails, inspect as file_details},
    open_with,
};
pub use details::look::{FolderLook, read as folder_look, set as set_folder_look};
pub use details::properties::{
    Measurements, program_allowed, set_default_app, set_program_allowed,
};
pub use encryption::hold::{HOLD_FILE, HOLD_VAULT, hold_file, hold_vault};
pub use encryption::native as vaults;
pub use files::entries::{create_empty_file, create_empty_folder, named_mime_type, rename_entry};
pub use files::folders::list_folders;
pub use files::trash::{Trashed, put as trash_item, put_denied, put_or_defer, restore_item};
pub use history::native as transfers;
pub use integration::file_actions;
pub use integration::file_manager_bus::{
    install as install_file_manager_bus, run as run_file_manager_bus,
};
pub use integration::portal::{install as install_file_chooser_portal, run as run_portal_backend};
pub use integration::terminal::open as open_terminal;
pub use integration::{
    chooser::{ChooserConfig, ChooserFilter, ChooserMode, ChooserResponse},
    confinement::current as chooser_confinement,
    portal::run_native as run_native_portal,
};
pub use locations::cloud::is_cloud;
pub use locations::drives::{
    belongs_to_someone_else, can_manage as can_manage_drives, closed_windows,
    explore as explore_space, manage as manage_drive, open_windows, usage as drive_usage,
};
pub use locations::network as servers;

const APP_NAME: &str = "Rover";
const APP_ID: &str = "com.lantharos.rover";

/// Says why, when the organization keeps this account from browsing files.
pub fn browsing_refused() -> bool {
    let refused = !integration::confinement::browsing_allowed();
    if refused {
        eprintln!("{}", luft_i18n::t!(l10n::L10N, "rover-managed"));
    }
    refused
}

pub fn run_app() -> ! {
    integration::activation::claim_before_threads();
    let state = RoverState::new();
    luft_app::run(
        &state.events,
        |window| {
            let working = state.clone();
            let window =
                glass_window(window, APP_NAME, Some(APP_ID)).on_close_requested(move |_| {
                    let busy = working.queue.is_busy();
                    if busy {
                        working.events.emit(CLOSE_ASKED, ());
                    }
                    !busy
                });
            app::bridge::register(window, &state)
        },
        locations::drives::watch_mounts,
    )
}

const SIDEBAR_WIDTH: i32 = 260;

fn glass_window(window: SabineWindow, title: &str, single_instance: Option<&str>) -> SabineWindow {
    framed(window, title, single_instance, SIDEBAR_WIDTH)
}

fn framed(
    window: SabineWindow,
    title: &str,
    single_instance: Option<&str>,
    sidebar_width: i32,
) -> SabineWindow {
    GlassWindow {
        title,
        size: (1200, 800),
        min_size: (800, 600),
        sidebar_width,
        single_instance,
        backdrop: Backdrop::WINDOW,
    }
    .apply(window)
}
