use anyhow::{Result, bail};
use luft_accounts::types::{CalendarAccess, Provider, Service};

use crate::bus::Error;
use crate::hub::Hub;
use crate::providers::oauth::Denied;
use crate::providers::tokens::token;
use crate::providers::{apps, caldav};
use crate::store::Secret;

/// Names why there's no token, so people hear whether to sign in again.
fn named(error: anyhow::Error) -> anyhow::Error {
    match error.downcast::<Denied>() {
        Ok(Denied::Unreachable(words)) => Error::Offline(words).into(),
        Ok(Denied::Refused(words)) => Error::SignIn(words).into(),
        Err(error) => error,
    }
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
        bail!(Error::SignIn(
            "The saved sign-in is missing. Sign in again.".to_owned()
        ));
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
            .await
            .map_err(named)?,
        },
        (Provider::Google, Secret::Token { token: saved }) => CalendarAccess::CaldavToken {
            url: caldav::google_address(&record.user),
            token: token(hub, id, &apps::GOOGLE, saved, None)
                .await
                .map_err(named)?,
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
        (Provider::Icloud, _) => bail!(Error::SignIn(
            "iCloud calendars need an app-specific password.".to_owned()
        )),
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
