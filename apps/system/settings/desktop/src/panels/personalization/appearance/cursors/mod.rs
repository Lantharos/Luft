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
use luft_app::launch::{self, Token};
use serde::Deserialize;

pub use install::install as install_theme;
use installed::UserThemes;
pub use preview::preview;
pub use store::browse;
pub use themes::{list, search_path};

#[derive(Deserialize)]
pub struct Product {
    id: u64,
    token: Option<String>,
}

fn launch(uri: &str, token: Option<&str>) -> Result<(), String> {
    launch::open(uri, token).map_err(|error| error.to_string())
}

pub fn open_page(Product { id, token }: Product) -> Result<(), String> {
    launch(&store::product_page(id), token.as_deref())
}

pub fn open_folder(Token { token }: Token) -> Result<(), String> {
    let user = UserThemes::new()?;
    std::fs::create_dir_all(user.icons()).map_err(|error| error.to_string())?;
    launch(&gio::File::for_path(user.icons()).uri(), token.as_deref())
}

pub fn remove(name: &str) -> Result<(), String> {
    UserThemes::new()?.remove(name)
}
