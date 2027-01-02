use std::path::{Path, PathBuf};

pub use super::commands::{
    Opened, PasswordChange, SavedKey, ShareTo, change, decrypt, encrypt, enroll, lock, my_key,
    open, print_recovery_key, save_recovery_key, share, ways,
};
pub use super::idle::{minutes as idle_minutes, set as set_idle_minutes};
pub use super::keep_hidden_suffix;
pub use super::keys::{PluggedKey, cancel as cancel_key, plugged as plugged_key};
pub use super::lock::{SecurityKey, Ways};
pub use super::unlocking::Unlocking;
use super::{files, vault};

pub fn is_locked(path: &Path, directory: bool) -> bool {
    if directory {
        vault::is_vault(path)
    } else {
        files::is_locked(path)
    }
}

pub fn inside_locked(path: &Path) -> bool {
    path.ancestors().any(vault::is_vault)
        || path
            .canonicalize()
            .is_ok_and(|resolved| resolved != path && resolved.ancestors().any(vault::is_vault))
}

/// The encrypted folder that holds what used to be at `path`, or that `path` is in.
pub fn vault_of(path: &Path) -> Option<PathBuf> {
    path.ancestors()
        .flat_map(|folder| [folder.to_owned(), vault::locked_name(folder)])
        .find(|folder| vault::is_vault(folder))
}

pub fn open_folders() -> Vec<String> {
    vault::open_folders()
        .into_iter()
        .filter_map(|path| path.into_os_string().into_string().ok())
        .collect()
}
