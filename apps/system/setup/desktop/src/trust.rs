use luft_app::recovery::computer;
use luft_i18n::t;
use luft_trust::{TRUST, get, group};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::L10N;
use crate::installer;
use crate::installer::named;
use crate::key_drives::sheet;

#[derive(Serialize, Deserialize, Default, Type)]
#[serde(rename_all = "kebab-case")]
pub enum SecureBoot {
    On,
    Off,
    Setup,
    #[default]
    Unsupported,
}

#[derive(Serialize, Deserialize, Default, Type)]
#[serde(rename_all = "kebab-case")]
pub enum SigningKey {
    #[default]
    None,
    Pending,
    Enrolled,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TrustState {
    pub secure_boot: SecureBoot,
    pub key: SigningKey,
    pub key_available: bool,
}

pub async fn state() -> Result<Option<TrustState>, String> {
    Ok(TRUST.read().await?.map(|properties| {
        let key = group(&properties, "SigningKey");
        TrustState {
            secure_boot: named(get(&properties, "SecureBoot")),
            key: named(get(&key, "State")),
            key_available: get(&key, "Available").unwrap_or_default(),
        }
    }))
}

/// Readies Luft’s key for Secure Boot, and gives the code the next start asks for.
pub async fn enroll() -> Result<String, String> {
    installer::call("EnrollSigningKey", &()).await
}

pub async fn recovery_key() -> Result<String, String> {
    luft_trust::call(&TRUST, "GenerateRecoveryKey", &()).await
}

pub async fn print_key(key: &str) -> Result<bool, String> {
    sheet(key, &computer())
        .print(&t!(L10N, "desktop-recovery-not-printed"))
        .await
}
