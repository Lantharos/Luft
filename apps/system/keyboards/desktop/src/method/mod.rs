pub(crate) mod definition;
mod import;
mod store;

use std::path::Path;

use crate::library::Made;
pub use definition::Method;
pub use store::{
    ENGINE_PREFIX, MethodEntry, SavedMethod, create_named, engine_name, export, list, open, remove,
    save,
};

pub fn is_method_file(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|extension| extension.to_str()),
        Some("mim" | "toml" | "txt")
    )
}

pub fn import_path(path: &Path) -> Result<Made, String> {
    store::create(import::read(path)?)
}
