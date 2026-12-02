//! Encrypting files and folders: files in the age format, folders as gocryptfs
//! vaults, opened with a password, a security key or a recovery key.

mod commands;
pub mod files;
pub mod hold;
mod identity;
mod keys;
pub mod lock;
mod private;
mod unlocking;
pub mod vault;

use luft_app::{Commands, Empty};
use sabine::SabineWindow;
use serde::Deserialize;
use specta::Type;

use crate::app::state::RoverState;

#[derive(Deserialize, Type)]
struct Located {
    path: String,
}

#[derive(Deserialize, Type)]
struct RecoveryKey {
    key: String,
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
        .with_async("encryption_enroll", state, commands::enroll)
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
        .command_async("encryption_save_key", |RecoveryKey { key }| {
            commands::save_recovery_key(key)
        })
        .command_async("encryption_print_key", |RecoveryKey { key }| {
            commands::print_recovery_key(key)
        })
}
