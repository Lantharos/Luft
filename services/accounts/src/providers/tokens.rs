use std::collections::HashMap;
use std::sync::Mutex;

use anyhow::Result;
use time::OffsetDateTime;
use zeroize::Zeroizing;

use super::{apps, oauth};
use crate::hub::Hub;

const EARLY: time::Duration = time::Duration::minutes(5);

/// Access tokens Luft uses itself, kept until shortly before they run out.
#[derive(Default)]
pub struct Tokens {
    fresh: Mutex<HashMap<String, (Zeroizing<String>, OffsetDateTime)>>,
}

impl Tokens {
    pub fn get(&self, account: &str) -> Option<Zeroizing<String>> {
        let fresh = self.fresh.lock().expect("never poisoned");
        fresh
            .get(account)
            .filter(|(_, until)| *until - EARLY > OffsetDateTime::now_utc())
            .map(|(token, _)| token.clone())
    }

    pub fn forget(&self, account: &str) {
        self.fresh.lock().expect("never poisoned").remove(account);
    }
}

pub async fn token(
    hub: &Hub,
    account: &str,
    app: &'static apps::App,
    saved: Zeroizing<String>,
    scope: Option<&'static str>,
) -> Result<String> {
    if let Some(token) = hub.tokens.get(account) {
        return Ok(token.to_string());
    }
    let (token, until) =
        tokio::task::spawn_blocking(move || oauth::refresh(app, &saved, scope)).await??;
    hub.tokens
        .fresh
        .lock()
        .expect("never poisoned")
        .insert(account.to_owned(), (token.clone(), until));
    Ok(token.to_string())
}
