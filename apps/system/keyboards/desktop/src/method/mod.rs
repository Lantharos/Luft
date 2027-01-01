pub mod definition;
mod import;
mod store;

use std::path::Path;

pub use store::{
    ENGINE_PREFIX, SavedMethod, Summary, create, engine_name, list, open, remove, save,
};

pub fn is_method_file(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|extension| extension.to_str()),
        Some("mim" | "toml" | "txt")
    )
}

pub fn import_path(path: &Path) -> Result<SavedMethod, String> {
    store::create(import::read(path)?)
}
