mod archives;
mod details;
mod encryption;
mod files;
mod history;
mod integration;
mod l10n;
mod locations;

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
pub use files::identity;
pub use files::transfer::seen::Seen;
pub use files::trash::{Trashed, put as trash_item, put_denied, put_or_defer, restore_item};
pub use history::native as transfers;
pub use integration::activation::claim_before_threads as claim_activation;
pub use integration::file_actions;
pub use integration::file_manager_bus::{
    install as install_file_manager_bus, run as run_file_manager_bus,
};
pub use integration::portal::install as install_file_chooser_portal;
pub use integration::terminal::open as open_terminal;
pub use integration::{
    chooser::{ChooserConfig, ChooserFilter, ChooserMode, ChooserResponse},
    confinement::current as chooser_confinement,
    portal::run as run_portal_backend,
};
pub use locations::cloud::is_cloud;
pub use locations::drives::{
    belongs_to_someone_else, can_manage as can_manage_drives, closed_windows,
    explore as explore_space, manage as manage_drive, open_windows, usage as drive_usage,
};
pub use locations::network as servers;

const APP_ID: &str = "com.lantharos.rover";

/// Says why, when the organization keeps this account from browsing files.
pub fn browsing_refused() -> bool {
    let refused = !integration::confinement::browsing_allowed();
    if refused {
        eprintln!("{}", luft_i18n::t!(l10n::L10N, "rover-managed"));
    }
    refused
}
