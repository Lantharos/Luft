mod archive;
mod download;
mod install;
mod installed;
mod preview;
mod store;
mod themes;
mod vetting;
mod xcursor;

use gio::prelude::*;
use luft_app::launch;

pub use install::{InstallState, install};
use installed::UserThemes;
pub use preview::preview;
pub use store::{Order, StorePage, browse, thumbnail};
pub use themes::{CursorTheme, list, search_path};

fn launch(uri: &str, token: Option<&str>) -> Result<(), String> {
    launch::open(uri, token).map_err(|error| error.to_string())
}

pub fn open_page(id: u64, token: Option<&str>) -> Result<(), String> {
    launch(&store::product_page(id), token)
}

pub fn open_folder(token: Option<&str>) -> Result<(), String> {
    let user = UserThemes::new()?;
    std::fs::create_dir_all(user.icons()).map_err(|error| error.to_string())?;
    launch(&gio::File::for_path(user.icons()).uri(), token)
}

pub fn remove(name: &str) -> Result<(), String> {
    UserThemes::new()?.remove(name)
}
