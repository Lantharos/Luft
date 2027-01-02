use std::cell::RefCell;

use adler::{App, Channel, State, Topic, command};
use gio::prelude::*;
use gio::{Cancellable, File, FileMonitor, FileMonitorFlags};
use rover_lib::vaults::{
    self, Opened, PasswordChange, PluggedKey, SavedKey, SecurityKey, ShareTo, Unlocking, Ways,
};

/// The paths of encrypted folders that are open.
pub static OPEN_VAULTS: Topic<[String]> = Topic::new("open-vaults").from_setup();

/// The security key plugged in, for as long as one is looked for.
pub static SECURITY_KEY: Topic<Option<PluggedKey>> = Topic::new("security-key");

/// Hears when devices come and go, while a security key is looked for.
#[derive(Default)]
pub struct KeyWatch(RefCell<Option<FileMonitor>>);

pub fn announce(app: &App) {
    app.send(&OPEN_VAULTS, &vaults::open_folders());
}

/// What can open something that is encrypted.
#[command]
pub fn ways(path: String) -> Result<Ways, String> {
    vaults::ways(&path)
}

/// Encrypts files and folders, and gives the key that still opens them when all else is lost.
/// Nothing when it was called off before any was done.
#[command]
pub async fn encrypt(
    app: App,
    paths: Vec<String>,
    password: Option<String>,
    keys: Vec<SecurityKey>,
) -> Result<Option<String>, String> {
    let recovery = vaults::encrypt(paths, password, keys).await;
    announce(&app);
    recovery
}

#[command]
pub async fn decrypt(app: App, paths: Vec<String>, unlocking: Unlocking) -> Result<(), String> {
    let decrypted = vaults::decrypt(paths, unlocking).await;
    announce(&app);
    decrypted
}

/// Opens an encrypted file in its app, or an encrypted folder in its place.
#[command]
pub async fn open_locked(app: App, path: String, unlocking: Unlocking) -> Result<Opened, String> {
    let opened = vaults::open(path, unlocking, app.activation_token().await).await;
    announce(&app);
    opened
}

/// Locks a folder that is open.
#[command]
pub async fn lock(app: App, path: String) -> Result<(), String> {
    let locked = adler::blocking(move || vaults::lock(&path)).await;
    announce(&app);
    locked
}

/// Sets up a security key to encrypt with, and says which touch it waits for.
#[command]
pub async fn enroll_key(pin: Option<String>, touch: Channel<u8>) -> Result<SecurityKey, String> {
    vaults::enroll(pin, move |step| touch.send(step)).await
}

/// Changes what opens something that is encrypted.
#[command]
pub async fn change_lock(
    path: String,
    unlocking: Unlocking,
    password: PasswordChange,
    keys: Vec<SecurityKey>,
) -> Result<(), String> {
    vaults::change(path, unlocking, password, keys).await
}

/// Saves an encrypted copy for someone else, and gives whether a place for it was picked.
#[command]
pub async fn share_encrypted(
    path: String,
    unlocking: Option<Unlocking>,
    to: ShareTo,
) -> Result<bool, String> {
    vaults::share(path, unlocking, to).await
}

/// The key other people encrypt files to for whoever is signed in.
#[command]
pub async fn own_key() -> Result<String, String> {
    vaults::my_key().await
}

/// After how many minutes without use an open folder locks itself, or 0 for never.
#[command]
pub fn lock_after() -> u32 {
    vaults::idle_minutes()
}

#[command]
pub fn set_lock_after(minutes: u32) -> Result<(), String> {
    vaults::set_idle_minutes(minutes)
}

/// Saves the key that still opens these files when all else is lost.
#[command]
pub async fn save_recovery_key(key: String, opens: Vec<String>) -> Result<SavedKey, String> {
    vaults::save_recovery_key(key, opens).await
}

/// Prints a recovery key, and gives whether that wasn't called off.
#[command]
pub async fn print_recovery_key(key: String) -> Result<bool, String> {
    vaults::print_recovery_key(key).await
}

fn find_key(app: &App) {
    let app = app.clone();
    adler::spawn(async move {
        app.send(&SECURITY_KEY, &adler::blocking(vaults::plugged_key).await);
    });
}

/// Looks for a security key now and whenever a device comes or goes.
#[command]
pub fn watch_for_key(app: App, watch: State<KeyWatch>) {
    find_key(&app);
    let monitor = File::for_path("/dev")
        .monitor_directory(FileMonitorFlags::NONE, Cancellable::NONE)
        .ok();
    if let Some(monitor) = &monitor {
        monitor.connect_changed(move |_, file, _, _| {
            if file
                .basename()
                .is_some_and(|name| name.to_string_lossy().starts_with("hidraw"))
            {
                find_key(&app);
            }
        });
    }
    watch.0.replace(monitor);
}

#[command]
pub fn forget_key(app: App, watch: State<KeyWatch>) {
    watch.0.take();
    app.send(&SECURITY_KEY, &None);
}

/// Stops waiting for a security key to be touched.
#[command]
pub fn cancel_key() {
    vaults::cancel_key();
}
