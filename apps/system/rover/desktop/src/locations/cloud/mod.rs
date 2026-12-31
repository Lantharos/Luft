mod documents;
mod signin;

use std::path::{Path, PathBuf};
use std::sync::OnceLock;

static CLOUD_ROOT: OnceLock<PathBuf> = OnceLock::new();

pub fn root() -> &'static Path {
    CLOUD_ROOT.get_or_init(|| gio::glib::home_dir().join("Cloud"))
}

pub fn is_cloud(path: &str) -> bool {
    Path::new(path).starts_with(root())
}
