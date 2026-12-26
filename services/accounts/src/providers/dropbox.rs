use anyhow::{Context, Result};
use luft_accounts::types::Provider;
use serde::Deserialize;

use super::trouble::offline;
use super::{encode_path, http};
use crate::bus::Error;

#[derive(Deserialize)]
struct Account {
    email: String,
}

pub fn email(access: &str) -> Result<String> {
    let account: Account = http()
        .post("https://api.dropboxapi.com/2/users/get_current_account")
        .header("Authorization", &format!("Bearer {access}"))
        .content_type("application/json")
        .send("null")
        .with_context(|| Error::Offline(offline(Provider::Dropbox)))?
        .body_mut()
        .read_json()
        .context("the answer couldn't be read")?;
    Ok(account.email)
}

pub fn web_address(path: &str, folder: bool) -> String {
    match path.rsplit_once('/') {
        _ if folder || path.is_empty() => {
            format!("https://www.dropbox.com/home/{}", encode_path(path))
        }
        Some((parent, name)) => format!(
            "https://www.dropbox.com/home/{}?preview={}",
            encode_path(parent),
            encode_path(name)
        ),
        None => format!("https://www.dropbox.com/home?preview={}", encode_path(path)),
    }
}
