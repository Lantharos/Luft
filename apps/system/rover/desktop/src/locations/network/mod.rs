mod discover;
mod mounts;
mod session;

use std::path::Path;
use std::sync::OnceLock;

pub use discover::{NetworkPlace, browse};
pub use session::{Answer, NetworkAsk, mount, respond};

static FUSE_ROOT: OnceLock<String> = OnceLock::new();

pub fn is_remote(path: &str) -> bool {
    let root = FUSE_ROOT.get_or_init(|| {
        gio::glib::user_runtime_dir()
            .join("gvfs")
            .to_string_lossy()
            .into_owned()
    });
    Path::new(path).starts_with(root)
}
