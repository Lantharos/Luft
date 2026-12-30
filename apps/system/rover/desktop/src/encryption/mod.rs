//! Encrypting files and folders: files in the age format, folders as gocryptfs
//! vaults, opened with a password, a security key or a recovery key.

mod commands;
pub mod files;
pub mod hold;
mod identity;
mod keys;
pub mod lock;
pub mod native;
mod private;
mod unlocking;
pub mod vault;

use std::ffi::OsString;
use std::path::Path;

use luft_app::{Commands, Empty};
use sabine::SabineWindow;
use serde::Deserialize;
use specta::Type;

use crate::app::events::ENCRYPTION_TOUCH;
use crate::app::state::RoverState;

#[derive(Deserialize, Type)]
struct Located {
    path: String,
}

#[derive(Deserialize, Type)]
struct RecoveryKey {
    key: String,
}

#[derive(Deserialize, Type)]
struct SavingKey {
    key: String,
    opens: Vec<String>,
}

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

pub fn register(window: SabineWindow, state: &RoverState) -> SabineWindow {
    window
        .command("encryption_ways", |Located { path }| commands::ways(&path))
        .command("encryption_key", |Empty {}| Ok(commands::plugged_key()))
        .with_async("encryption_enroll", state, |state, input| {
            let events = state.events.clone();
            let touched = move |step| {
                events.emit(ENCRYPTION_TOUCH, step);
            };
            commands::enroll(touched, input)
        })
        .command("encryption_cancel_key", |Empty {}| {
            keys::cancel();
            Ok(())
        })
        .with_async("encrypt_items", state, commands::encrypt)
        .with_async("decrypt_items", state, commands::decrypt)
        .with_async("encryption_open", state, commands::open)
        .command("encryption_lock", |Located { path }| commands::lock(&path))
        .command_async("encryption_change", commands::change)
        .command_async("encryption_share", commands::share)
        .command_async("encryption_my_key", |Empty {}| commands::my_key())
        .command_async("encryption_save_key", |SavingKey { key, opens }| {
            commands::save_recovery_key(key, opens)
        })
        .command_async("encryption_print_key", |RecoveryKey { key }| {
            commands::print_recovery_key(key)
        })
}
