use std::collections::BTreeMap;
use std::fs;
use std::sync::Arc;

use anyhow::{Result, bail};
use luft_accounts::types::{Provider, Service};
use zeroize::Zeroizing;

use crate::bus::Error;
use crate::drives;
use crate::hub::Hub;
use crate::store::{Record, Secret, new_id};

const GOOGLE_CONSENT: &str = "Sign in to Google again to allow what this account is now used for.";

pub struct NewAccount {
    pub provider: Provider,
    pub user: String,
    pub server: Option<String>,
    pub options: BTreeMap<String, String>,
    pub secret: Secret,
    pub services: Vec<Service>,
}

/// What an account is for: what people asked for that its provider offers,
/// or all it offers.
pub fn services(provider: Provider, asked: &[Service]) -> Vec<Service> {
    let offered = provider.services();
    let chosen: Vec<Service> = offered
        .iter()
        .copied()
        .filter(|service| asked.contains(service))
        .collect();
    if chosen.is_empty() {
        offered.to_vec()
    } else {
        chosen
    }
}

fn folder_name(provider: Provider, services: &[Service]) -> &'static str {
    if provider == Provider::Google && services.contains(&Service::Files) {
        "Google Drive"
    } else {
        provider.name()
    }
}

pub async fn add(hub: &Arc<Hub>, account: NewAccount, replacing: Option<String>) -> Result<String> {
    let signing_in_again = replacing.is_some();
    let existing = replacing.or_else(|| {
        hub.records()
            .all()
            .iter()
            .find(|record| {
                record.provider == account.provider
                    && record.user.eq_ignore_ascii_case(&account.user)
                    && record.server == account.server
            })
            .map(|record| record.id.clone())
    });
    let id = match existing {
        Some(id) => {
            hub.keyring.store(&id, &account.secret).await?;
            hub.tokens.forget(&id);
            hub.records().edit(&id, |record| {
                record.user = account.user;
                record.options = account.options;
                record.sign_in_again = None;
                if !signing_in_again {
                    record.services = account.services;
                }
            })?;
            id
        }
        None => {
            let id = new_id();
            hub.keyring.store(&id, &account.secret).await?;
            let wanted = match (&account.server, account.provider) {
                (Some(server), Provider::Caldav) => url::Url::parse(server)
                    .ok()
                    .and_then(|url| url.host_str().map(str::to_owned)),
                _ => None,
            };
            let name = hub.records().unique_name(
                wanted
                    .as_deref()
                    .unwrap_or(folder_name(account.provider, &account.services)),
                None,
            );
            hub.records().add(Record {
                id: id.clone(),
                provider: account.provider,
                name,
                user: account.user,
                server: account.server,
                options: account.options,
                kept: Vec::new(),
                skipped: Vec::new(),
                conflicts: Vec::new(),
                sign_in_again: None,
                services: account.services,
            })?;
            id
        }
    };
    hub.accounts_changed().await;
    if hub
        .records()
        .get(&id)
        .is_some_and(|record| record.uses(Service::Files))
    {
        bring_files(hub, &id);
    }
    Ok(id)
}

fn bring_files(hub: &Arc<Hub>, account: &str) {
    let attaching = hub.clone();
    let account = account.to_owned();
    tokio::spawn(async move {
        if drives::attach(&attaching, &account).await.is_ok() {
            drives::report(
                &attaching,
                &account,
                drives::sync(&attaching, &account).await,
            )
            .await;
        }
    });
}

/// Changes what an account is for. Turning off its files first brings what
/// is kept on this computer to the cloud; turning on iCloud's calendars needs
/// an app-specific `password` the first time.
pub async fn set_services(
    hub: &Arc<Hub>,
    id: &str,
    asked: &[Service],
    password: Option<Zeroizing<String>>,
) -> Result<()> {
    let record = hub
        .records()
        .get(id)
        .cloned()
        .ok_or_else(Error::account_gone)?;
    let wanted: Vec<Service> = record
        .provider
        .services()
        .iter()
        .copied()
        .filter(|service| asked.contains(service))
        .collect();
    if wanted.is_empty() {
        bail!(Error::Unreadable(
            "An account has to be used for something.".to_owned()
        ));
    }
    if record.provider == Provider::Icloud && wanted.contains(&Service::Calendars) {
        keep_calendar_password(hub, id, password).await?;
    }
    let consent =
        record.provider == Provider::Google && wanted.iter().any(|service| !record.uses(*service));
    let files_before = record.uses(Service::Files);
    let files_after = wanted.contains(&Service::Files);
    if files_before && !files_after {
        drives::reach_cloud(hub, &record).await?;
        drives::detach(hub, &record).await;
    }
    hub.records().edit(id, |record| {
        record.services = wanted;
        if consent {
            record.sign_in_again = Some(GOOGLE_CONSENT.to_owned());
        }
    })?;
    hub.accounts_changed().await;
    hub.drives_changed().await;
    if files_after && !files_before && !consent {
        bring_files(hub, id);
    }
    Ok(())
}

async fn keep_calendar_password(
    hub: &Hub,
    id: &str,
    password: Option<Zeroizing<String>>,
) -> Result<()> {
    let Some(Secret::Apple {
        password: apple,
        trust_token,
        cookies,
        calendar_password,
    }) = hub.keyring.load(id).await?
    else {
        bail!("The saved sign-in is missing. Sign in again.");
    };
    let calendar_password = match (password, calendar_password) {
        (Some(typed), _) => typed,
        (None, Some(_)) => return Ok(()),
        (None, None) => bail!(Error::Unreadable(
            "iCloud calendars need an app-specific password.".to_owned()
        )),
    };
    let secret = Secret::Apple {
        password: apple,
        trust_token,
        cookies,
        calendar_password: Some(calendar_password),
    };
    hub.keyring.store(id, &secret).await
}

pub async fn rename(hub: &Arc<Hub>, id: &str, wanted: &str) -> Result<()> {
    let record = hub
        .records()
        .get(id)
        .cloned()
        .ok_or_else(Error::account_gone)?;
    let name = hub.records().unique_name(wanted, Some(id));
    if name == record.name {
        return Ok(());
    }
    drives::rename(hub, &record, &name).await?;
    hub.accounts_changed().await;
    Ok(())
}

pub async fn remove(hub: &Arc<Hub>, id: &str, discard_unsynced: bool) -> Result<()> {
    let record = hub
        .records()
        .get(id)
        .cloned()
        .ok_or_else(Error::account_gone)?;
    if record.uses(Service::Files) {
        let reached = drives::reach_cloud(hub, &record).await;
        if !discard_unsynced {
            reached?;
        }
        drives::detach(hub, &record).await;
    }
    hub.keyring.delete(id).await?;
    hub.records().remove(id)?;
    let leftovers = [hub.paths.kept(id), hub.paths.bisync(id)];
    let filters = hub.paths.filters(id);
    let _ = tokio::task::spawn_blocking(move || {
        for leftover in leftovers {
            let _ = fs::remove_dir_all(leftover);
        }
        let _ = fs::remove_file(filters);
    })
    .await;
    hub.accounts_changed().await;
    hub.drives_changed().await;
    Ok(())
}
