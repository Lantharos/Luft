pub mod service;
pub mod sessions;

use std::path::Path;

use luft_i18n::t;

use crate::L10N;
use service::AuthorizedKey;

const LONGEST_KEY: u64 = 16 * 1024;

pub async fn keys() -> Result<Vec<AuthorizedKey>, String> {
    let keys: Vec<(String, String, String)> = service::change("AuthorizedKeys", &()).await?;
    Ok(keys.into_iter().map(AuthorizedKey::from).collect())
}

pub async fn add_key(key: &str) -> Result<(), String> {
    let _: (String, String, String) = service::change("AddAuthorizedKey", &key.trim()).await?;
    Ok(())
}

/// Reads the key in a file.
pub fn read_key(file: &Path) -> Result<String, String> {
    let unreadable = |_| t!(L10N, "desktop-remote-login-unreadable");
    if std::fs::metadata(file).map_err(unreadable)?.len() > LONGEST_KEY {
        return Err(t!(L10N, "desktop-remote-login-unreadable"));
    }
    std::fs::read_to_string(file)
        .map(|text| text.trim().to_owned())
        .map_err(unreadable)
}
