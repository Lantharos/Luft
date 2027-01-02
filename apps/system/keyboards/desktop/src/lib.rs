pub mod characters;
mod compose;
mod engine;
pub mod files;
mod ibus;
mod l10n;
pub mod layout;
mod library;
pub mod method;
mod paths;
pub mod sources;
mod typing;

use std::path::Path;

pub use ibus::serve as serve_input_methods;
pub use library::{Kind, Library, Made};
pub use typing::{TryLayout, TryMethod, Typed};

pub fn list_input_methods() -> String {
    ibus::engines(&method::list())
}

/// Adds a layout or an input method from a file.
pub fn import(path: &Path) -> Result<Made, String> {
    if method::is_method_file(path) {
        method::import_path(path)
    } else {
        layout::import_path(path)
    }
}
