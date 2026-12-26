use anyhow::{Result, bail};
use luft_accounts::types::{CalendarAccess, Provider, Service};
use luft_i18n::t;

use crate::L10N;
use crate::bus::Error;
use crate::hub::Hub;
use crate::providers::tokens::token;
use crate::providers::{apps, caldav};
use crate::store::Secret;

/// How the calendar service reaches an account's calendars.
pub async fn access(hub: &Hub, id: &str) -> Result<CalendarAccess> {
    let record = hub
        .records()
        .get(id)
        .filter(|record| record.uses(Service::Calendars))
        .cloned()
        .ok_or_else(|| Error::Gone(t!(L10N, "account-without-calendars")))?;
    let Some(secret) = hub.keyring.load(id).await? else {
        bail!(Error::SignIn(t!(L10N, "again-missing")));
    };
    let user = record
        .options
        .get("user")
        .cloned()
        .unwrap_or(record.user.clone());
    let server = record.server.clone().unwrap_or_default();
    Ok(match (record.provider, secret) {
        (Provider::Google, Secret::Token { token: saved }) => CalendarAccess::CaldavToken {
            url: caldav::google_address(&record.user),
            token: token(hub, id, &apps::GOOGLE, saved).await?,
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
        (Provider::Icloud, _) => bail!(Error::SignIn(t!(L10N, "again-apple-calendars"))),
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
        _ => bail!(Error::Gone(t!(L10N, "account-without-calendars"))),
    })
}
