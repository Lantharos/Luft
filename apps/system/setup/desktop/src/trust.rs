use luft_app::recovery::computer;
use luft_app::{Commands, Empty};
use luft_i18n::t;
use luft_trust::{TRUST, get, group};
use sabine::SabineWindow;
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::L10N;
use crate::installer;
use crate::installer::named;
use crate::key_drives::sheet;

#[derive(Serialize, Deserialize, Default, Type)]
#[serde(rename_all = "kebab-case")]
enum SecureBoot {
    On,
    Off,
    Setup,
    #[default]
    Unsupported,
}

#[derive(Serialize, Deserialize, Default, Type)]
#[serde(rename_all = "kebab-case")]
enum SigningKey {
    #[default]
    None,
    Pending,
    Enrolled,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct TrustState {
    secure_boot: SecureBoot,
    key: SigningKey,
    key_available: bool,
    tpm: bool,
    tpm_unlocks: bool,
    sealed: bool,
}

#[derive(Deserialize, Type)]
struct RecoveryKey {
    key: String,
}

async fn state(Empty {}: Empty) -> Result<Option<TrustState>, String> {
    Ok(TRUST.read().await?.map(|properties| {
        let key = group(&properties, "SigningKey");
        let disk = group(&properties, "Disk");
        TrustState {
            secure_boot: named(get(&properties, "SecureBoot")),
            key: named(get(&key, "State")),
            key_available: get(&key, "Available").unwrap_or_default(),
            tpm: get(&group(&properties, "Tpm"), "Usable").unwrap_or_default(),
            tpm_unlocks: get(&disk, "TpmUnlocks").unwrap_or_default(),
            sealed: get::<Vec<String>>(&disk, "Unlock")
                .is_some_and(|ways| ways.iter().any(|way| way == "tpm")),
        }
    }))
}

async fn enroll(Empty {}: Empty) -> Result<String, String> {
    installer::call("EnrollSigningKey", &()).await
}

async fn recovery_key(Empty {}: Empty) -> Result<String, String> {
    luft_trust::call(&TRUST, "GenerateRecoveryKey", &()).await
}

async fn print_key(RecoveryKey { key }: RecoveryKey) -> Result<bool, String> {
    sheet(&key, &computer())
        .print(&t!(L10N, "desktop-recovery-not-printed"))
        .await
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command_async("trust_state", state)
        .command_async("trust_enroll", enroll)
        .command_async("trust_recovery_key", recovery_key)
        .command_async("trust_print_key", print_key)
}
