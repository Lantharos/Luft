use adler::{App, Topic, command};
use disks_lib::formatting::Format;
use disks_lib::permission::unless_declined;
use disks_lib::protection::{self, DriveCheck};
use disks_lib::{Outcome, Protection, encryption};

use super::done;

/// How Luft protects the drives it keeps keys for.
pub static PROTECTION: Topic<Protection> = Topic::new("protection");

pub fn follow(app: &App) {
    let app = app.clone();
    adler::spawn(
        async move { disks_lib::watch_protection(|now| app.send(&PROTECTION, &now)).await },
    );
}

/// Unlocks a partition with a passphrase, or the one that’s remembered without one. What’s done is
/// `false` when there’s no key for it.
#[command]
pub async fn unlock(
    block: String,
    passphrase: Option<String>,
    remember: bool,
) -> Result<Option<Outcome<bool>>, String> {
    unless_declined(encryption::unlock(&block, passphrase.as_deref(), remember).await)
}

#[command]
pub async fn lock(block: String) -> Result<bool, String> {
    done(encryption::lock(&block).await)
}

#[command]
pub async fn change_passphrase(
    block: String,
    current: String,
    next: String,
) -> Result<Option<Outcome<()>>, String> {
    unless_declined(encryption::change_passphrase(&block, &current, &next).await)
}

#[command]
pub async fn remembers_passphrase(block: String) -> bool {
    encryption::is_remembered(&block).await
}

#[command]
pub async fn forget_passphrase(block: String) {
    encryption::stop_remembering(&block).await;
}

/// Whether a partition can be encrypted, and how.
#[command]
pub async fn check_encryption(block: String) -> Result<DriveCheck, String> {
    protection::check(&block).await
}

#[command]
pub async fn new_recovery_key() -> Result<String, String> {
    protection::recovery_key().await
}

/// Starts encrypting a partition with what’s on it.
#[command]
pub async fn encrypt(
    block: String,
    recovery_key: String,
    passphrase: String,
    auto_unlock: bool,
) -> Result<bool, String> {
    done(protection::encrypt(&block, &recovery_key, &passphrase, auto_unlock).await)
}

/// Formats a partition as an encrypted one.
#[command]
pub async fn format_encrypted(
    block: String,
    format: Format,
    recovery_key: String,
    auto_unlock: bool,
) -> Result<bool, String> {
    done(protection::format(&block, format, &recovery_key, auto_unlock).await)
}

/// Starts decrypting a partition with what’s on it.
#[command]
pub async fn decrypt(block: String, unlock: String) -> Result<Option<Outcome<()>>, String> {
    unless_declined(protection::decrypt(&block, &unlock).await)
}

#[command]
pub async fn set_up_unlocking(
    block: String,
    unlock: String,
    recovery_key: String,
    auto_unlock: bool,
) -> Result<Option<Outcome<()>>, String> {
    unless_declined(protection::set_up_unlocking(&block, &unlock, &recovery_key, auto_unlock).await)
}

#[command]
pub async fn pause_encryption(uuid: String) -> Result<(), String> {
    protection::pause(&uuid).await
}

#[command]
pub async fn resume_encryption(
    uuid: String,
    unlock: String,
) -> Result<Option<Outcome<()>>, String> {
    unless_declined(protection::resume(&uuid, &unlock).await)
}

#[command]
pub async fn show_recovery_key(uuid: String) -> Result<String, String> {
    protection::show_recovery_key(&uuid).await
}

/// Saves a recovery key as a file, and gives `false` when nobody chose one.
#[command]
pub async fn save_recovery_key(key: String, name: String) -> Result<bool, String> {
    protection::save_key(&key, &name).await
}

#[command]
pub async fn print_recovery_key(key: String, name: String) -> Result<bool, String> {
    protection::print_key(&key, &name).await
}
