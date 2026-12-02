use std::collections::HashMap;
use std::sync::Mutex;

use anyhow::{Result, bail};
use luft_accounts::types::{CalendarAccess, Provider, Service};
use time::OffsetDateTime;
use zeroize::Zeroizing;

use crate::bus::Error;
use crate::hub::Hub;
use crate::providers::{apps, caldav, oauth};
use crate::store::Secret;

const EARLY: time::Duration = time::Duration::minutes(5);

/// Access tokens for calendars, kept until shortly before they run out.
#[derive(Default)]
pub struct Tokens {
    fresh: Mutex<HashMap<String, (Zeroizing<String>, OffsetDateTime)>>,
}

impl Tokens {
    fn get(&self, account: &str) -> Option<Zeroizing<String>> {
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

async fn token(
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

/// How the calendar service reaches an account's calendars.
pub async fn access(hub: &Hub, id: &str) -> Result<CalendarAccess> {
    let record = hub
        .records()
        .get(id)
        .filter(|record| record.uses(Service::Calendars))
        .cloned()
        .ok_or_else(|| Error::Gone("That account isn't used for calendars.".to_owned()))?;
    let Some(secret) = hub.keyring.load(id).await? else {
        bail!("The saved sign-in is missing. Sign in again.");
    };
    let user = record
        .options
        .get("user")
        .cloned()
        .unwrap_or(record.user.clone());
    let server = record.server.clone().unwrap_or_default();
    Ok(match (record.provider, secret) {
        (Provider::Onedrive, Secret::Token { token: saved }) => CalendarAccess::Graph {
            token: token(
                hub,
                id,
                &apps::ONEDRIVE,
                saved,
                Some(apps::OUTLOOK_CALENDARS),
            )
            .await?,
        },
        (Provider::Google, Secret::Token { token: saved }) => CalendarAccess::CaldavToken {
            url: caldav::google_address(&record.user),
            token: token(hub, id, &apps::GOOGLE, saved, None).await?,
        },
        (
            Provider::Icloud,
            Secret::Apple {
                calendar_password: Some(password),
                ..
            },
        ) => CalendarAccess::Caldav {
            url: caldav::ICLOUD.to_owned(),
            user,
            password: password.to_string(),
        },
        (Provider::Icloud, _) => bail!("iCloud calendars need an app-specific password."),
        (Provider::Nextcloud, Secret::Password { password }) => CalendarAccess::Caldav {
            url: caldav::nextcloud_address(&server),
            user,
            password: password.to_string(),
        },
        (Provider::Caldav, Secret::Password { password }) => CalendarAccess::Caldav {
            url: server,
            user,
            password: password.to_string(),
        },
        _ => bail!("This account's calendars can't be reached."),
    })
}
