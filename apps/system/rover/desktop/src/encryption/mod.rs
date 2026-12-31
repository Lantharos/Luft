//! Encrypting files and folders: files in the age format, folders as gocryptfs
//! vaults, opened with a password, a security key or a recovery key.

mod commands;
pub mod files;
pub mod hold;
mod identity;
mod idle;
mod keys;
pub mod lock;
pub mod native;
mod private;
mod unlocking;
pub mod vault;

use std::ffi::OsString;
use std::path::Path;

/// The name a locked file or vault gets on disk when it's renamed to `name`:
/// Rover shows it without the suffix that marks it locked, and keeps it.
pub fn keep_hidden_suffix(path: &Path, name: &str) -> OsString {
    let mut renamed = OsString::from(name);
    if (path.is_file() && files::is_locked(path)) || vault::is_vault(path) {
        renamed.push(".");
        renamed.push(path.extension().unwrap_or_default());
    }
    renamed
}

/// Keeps this process out of core dumps, which would put passwords, keys and
/// decrypted files on disk, and out of reach of debuggers.
pub fn keep_from_dumps() {
    unsafe { libc::prctl(libc::PR_SET_DUMPABLE, 0) };
}
