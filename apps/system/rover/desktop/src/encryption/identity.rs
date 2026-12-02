//! The person's own age identity, which others lock files to when they share
//! them. Luft Keyring keeps it, so it opens only while they're signed in.

use age::pq;
use age::secrecy::ExposeSecret;
use luft_app::dbus::secrets;
use luft_i18n::t;
use tokio::sync::Mutex;
use zeroize::Zeroizing;

use crate::l10n::L10N;

const SECRET: &str = "age-identity";

static MAKING: Mutex<()> = Mutex::const_new(());

pub async fn own() -> Result<pq::Identity, String> {
    let _making = MAKING.lock().await;
    if let Some(stored) = secrets::load(crate::APP_ID, SECRET).await? {
        let stored = Zeroizing::new(stored);
        return std::str::from_utf8(&stored)
            .ok()
            .and_then(|text| text.parse().ok())
            .ok_or_else(|| t!(L10N, "rover-encryption-identity-damaged"));
    }
    let identity = pq::Identity::generate();
    secrets::store(
        crate::APP_ID,
        SECRET,
        identity.to_string().expose_secret().as_bytes(),
    )
    .await?;
    Ok(identity)
}

pub async fn recipient() -> Result<String, String> {
    Ok(own().await?.to_public().to_string())
}
