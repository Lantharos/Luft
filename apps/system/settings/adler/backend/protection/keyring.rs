use adler::{App, Builder, Topic, command, commands, topics};
use settings_lib::protection::keyring::bus::{self, SSH, STATUS};
use settings_lib::protection::keyring::snapshot::{Access, Keyring};
use settings_lib::protection::keyring::{self as keys, NewKey, watch};

use super::super::{following, outside};

/// The keyring and the SSH keys in it, unless there is none.
static KEYRING: Topic<Option<Keyring>> = Topic::new("keyring");

pub async fn follow(app: &App) {
    following(
        app,
        &KEYRING,
        watch::observe(|keyring| app.send(&KEYRING, &keyring)),
    )
    .await;
}

#[command]
async fn lock_keyring() -> Result<(), String> {
    Ok(bus::call(STATUS, "Lock", &()).await?)
}

/// Asks for what opens the keyring; false when the person gives up.
#[command]
async fn unlock_keyring() -> Result<bool, String> {
    Ok(bus::call(STATUS, "Unlock", &()).await?)
}

/// Asks for a PIN to open the keyring with, or takes it away.
#[command]
async fn set_keyring_pin(enabled: bool) -> Result<bool, String> {
    Ok(bus::call(STATUS, "SetPin", &(enabled,)).await?)
}

#[command]
async fn lock_keyring_with_screen(enabled: bool) -> Result<(), String> {
    Ok(bus::set_property(STATUS, "LockWithScreen", enabled).await?)
}

/// Has the security chip open the keyring again after it stopped doing that.
#[command]
async fn reseal_keyring() -> Result<(), String> {
    keys::reseal().await
}

/// Which apps keep something in the keyring, and who used it.
#[command]
async fn read_keyring_access() -> Result<Option<Access>, String> {
    keys::access().await
}

/// Deletes what an app keeps in the keyring, once the person confirms it.
#[command]
async fn forget_keyring_app(app: String) -> Result<bool, String> {
    keys::confirmed("ForgetApp", &(app,)).await
}

#[command]
async fn clear_keyring_history() -> Result<bool, String> {
    keys::confirmed("ClearHistory", &()).await
}

#[command]
async fn generate_ssh_key(name: String, kind: NewKey) -> Result<String, String> {
    keys::generate(&name, kind).await
}

#[command]
async fn read_ssh_public_key(key: String) -> Result<String, String> {
    Ok(bus::call(SSH, "PublicKey", &(key,)).await?)
}

/// Has the keyring ask each time something uses a key.
#[command]
async fn confirm_ssh_key(key: String, confirm: bool) -> Result<(), String> {
    keys::set_confirm(&key, confirm).await
}

#[command]
async fn load_ssh_key(key: String) -> Result<(), String> {
    Ok(bus::call(SSH, "SetLoaded", &(key, true)).await?)
}

#[command]
async fn remove_ssh_key(key: String) -> Result<(), String> {
    Ok(bus::call(SSH, "Remove", &(key,)).await?)
}

pub fn keyring(app: Builder) -> Builder {
    app.commands(outside(commands![
        lock_keyring,
        unlock_keyring,
        set_keyring_pin,
        lock_keyring_with_screen,
        reseal_keyring,
        read_keyring_access,
        forget_keyring_app,
        clear_keyring_history,
        generate_ssh_key,
        read_ssh_public_key,
        confirm_ssh_key,
        load_ssh_key,
        remove_ssh_key,
    ]))
    .topics(topics![KEYRING])
}
