pub mod service;
pub mod sessions;

use gio::prelude::*;
use luft_app::Empty;
use luft_app::portal::{self, Filter};
use luft_i18n::t;
use serde::Deserialize;

use crate::L10N;
use service::AuthorizedKey;

const LONGEST_KEY: u64 = 16 * 1024;

#[derive(Deserialize)]
pub struct NewKey {
    key: String,
}

pub async fn keys(Empty {}: Empty) -> Result<Vec<AuthorizedKey>, String> {
    let keys: Vec<(String, String, String)> = service::change("AuthorizedKeys", &()).await?;
    Ok(keys.into_iter().map(AuthorizedKey::from).collect())
}

pub async fn add_key(NewKey { key }: NewKey) -> Result<AuthorizedKey, String> {
    let added: (String, String, String) = service::change("AddAuthorizedKey", &key.trim()).await?;
    Ok(added.into())
}

pub async fn choose_key(Empty {}: Empty) -> Result<Option<String>, String> {
    let title = t!(L10N, "desktop-remote-login-choose-title");
    let filter = t!(L10N, "desktop-remote-login-filter");
    let Some(uri) = portal::open_file(
        &title,
        Filter {
            name: &filter,
            patterns: vec!["*.pub".to_owned()],
        },
    )
    .await?
    else {
        return Ok(None);
    };
    let path = gio::File::for_uri(&uri)
        .path()
        .ok_or_else(|| t!(L10N, "desktop-remote-login-unreadable"))?;
    let unreadable = |_| t!(L10N, "desktop-remote-login-unreadable");
    if std::fs::metadata(&path).map_err(unreadable)?.len() > LONGEST_KEY {
        return Err(t!(L10N, "desktop-remote-login-unreadable"));
    }
    std::fs::read_to_string(&path)
        .map(|text| Some(text.trim().to_owned()))
        .map_err(unreadable)
}
