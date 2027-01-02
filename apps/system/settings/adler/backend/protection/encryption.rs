use adler::{App, Builder, Topic, Type, command, commands, topics};
use futures_util::{StreamExt, stream};
use luft_dbus::power;
use luft_trust::{DRIVES, TRUST, call};
use serde::Serialize;
use settings_lib::security::homes::{self, Change};
use settings_lib::security::recovery;
use settings_lib::security::trust::{self, Trust};

use super::super::system::accounts::people;
use super::super::{outside, preview};

/// What protects this computer and the files on it.
static SECURITY: Topic<ComputerSecurity> = Topic::new("security");

#[derive(Serialize, Type, Default)]
struct ComputerSecurity {
    trust: Option<Trust>,
    error: Option<String>,
}

async fn publish(app: &App) {
    let security = match trust::read().await {
        Ok(trust) => ComputerSecurity { trust, error: None },
        Err(error) => ComputerSecurity {
            trust: None,
            error: Some(error),
        },
    };
    app.send(&SECURITY, &security);
}

pub async fn follow(app: &App) {
    if preview() {
        return;
    }
    let (trust, drives) = tokio::join!(TRUST.changes(), DRIVES.changes());
    let mut changes = stream::select_all([trust, drives].into_iter().flatten());
    loop {
        publish(app).await;
        if changes.next().await.is_none() {
            return;
        }
    }
}

#[command]
async fn generate_recovery_key() -> Result<String, String> {
    call(&TRUST, "GenerateRecoveryKey", &()).await
}

/// Whether these words can be a recovery key.
#[command]
fn check_recovery_key(key: String) -> bool {
    homes::check(key)
}

/// Saves a recovery key where the person wants it, unless they change their mind.
#[command]
async fn save_recovery_key(key: String) -> Result<bool, String> {
    recovery::save(&key).await
}

#[command]
async fn print_recovery_key(key: String) -> Result<bool, String> {
    recovery::print(&key).await
}

/// Changes who can open which files, and how.
#[command]
async fn change_private_home(app: App, change: Change) -> Result<(), String> {
    homes::change(change).await?;
    people(&app).await;
    Ok(())
}

/// Adds Luft’s own Secure Boot key with the next restart, and gives the code to type there.
#[command]
async fn enroll_signing_key() -> Result<String, String> {
    call(&TRUST, "EnrollSigningKey", &()).await
}

#[command]
async fn cancel_signing_key() -> Result<(), String> {
    call(&TRUST, "CancelSigningKeyEnrollment", &()).await
}

#[command]
async fn install_signed_startup() -> Result<(), String> {
    call(&TRUST, "InstallSignedStartup", &()).await
}

/// Removes the keys of others with the next restart, and gives the code to type there.
#[command]
async fn remove_other_keys() -> Result<String, String> {
    call(&TRUST, "RemoveOtherKeys", &()).await
}

#[command]
async fn keep_other_keys() -> Result<(), String> {
    call(&TRUST, "KeepOtherKeys", &()).await
}

#[command]
async fn restart() -> Result<(), String> {
    power::restart().await
}

#[command]
async fn restart_to_firmware() -> Result<(), String> {
    power::restart_to_firmware().await
}

pub fn encryption(app: Builder) -> Builder {
    app.commands(outside(commands![
        generate_recovery_key,
        check_recovery_key,
        save_recovery_key,
        print_recovery_key,
        change_private_home,
        enroll_signing_key,
        cancel_signing_key,
        install_signed_startup,
        remove_other_keys,
        keep_other_keys,
        restart,
        restart_to_firmware,
    ]))
    .topics(topics![SECURITY])
}
