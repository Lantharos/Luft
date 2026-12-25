use std::path::PathBuf;

pub use luft_atomic::replace;

const SHARED_DATA: &str = "/usr/local/share:/usr/share";

/// The folders programs share their data in, from `XDG_DATA_DIRS`.
pub fn shared_data_folders() -> Vec<PathBuf> {
    std::env::var("XDG_DATA_DIRS")
        .ok()
        .filter(|folders| !folders.is_empty())
        .unwrap_or_else(|| SHARED_DATA.to_owned())
        .split(':')
        .filter(|folder| !folder.is_empty())
        .map(PathBuf::from)
        .collect()
}
