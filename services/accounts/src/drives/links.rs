use std::path::Path;

use anyhow::{Context, Result, bail};
use luft_accounts::types::Provider;
use luft_i18n::t;
use zeroize::Zeroizing;

use super::{google, locate, remote};
use crate::L10N;
use crate::bus::Error;
use crate::hub::Hub;
use crate::providers::trouble::explained;
use crate::providers::{dropbox, nextcloud};
use crate::store::{Record, Secret};

pub async fn share_link(hub: &Hub, path: &Path) -> Result<String> {
    let located = locate(hub, path)?;
    let record = &located.record;
    let relative = located.relative;
    let link = match record.provider {
        Provider::Dropbox => hub.rclone.public_link(&remote(&record.id), &relative).await,
        Provider::Nextcloud => {
            let password = password(hub, record).await?;
            let server = record.server.clone().context("the account has no server")?;
            let user = record.user.clone();
            tokio::task::spawn_blocking(move || {
                nextcloud::share_link(&server, &user, &password, &relative)
            })
            .await?
        }
        Provider::Google => google::share(hub, record, &relative).await,
        Provider::Icloud | Provider::Webdav | Provider::Caldav => {
            bail!(Error::Failed(t!(
                L10N,
                "drive-without-links",
                service = record.provider.name()
            )))
        }
    };
    link.map_err(|error| explained(record.provider, error).into())
}

pub async fn web_address(hub: &Hub, path: &Path) -> Result<String> {
    let located = locate(hub, path)?;
    let record = &located.record;
    let relative = located.relative;
    let folder = {
        let path = path.to_owned();
        tokio::task::spawn_blocking(move || path.is_dir()).await?
    };
    match record.provider {
        Provider::Dropbox => Ok(dropbox::web_address(&relative, folder)),
        Provider::Nextcloud => {
            let server = record
                .server
                .as_deref()
                .context("the account has no server")?;
            Ok(nextcloud::web_address(server, &relative, folder))
        }
        Provider::Google => google::link(hub, record, &relative)
            .await
            .map_err(|error| explained(record.provider, error).into()),
        Provider::Icloud | Provider::Webdav | Provider::Caldav => {
            bail!(Error::Failed(t!(
                L10N,
                "drive-without-pages",
                service = record.provider.name()
            )))
        }
    }
}

async fn password(hub: &Hub, record: &Record) -> Result<Zeroizing<String>> {
    match hub.keyring.load(&record.id).await? {
        Some(Secret::Password { password }) => Ok(password),
        _ => bail!(Error::SignIn(t!(L10N, "again-missing"))),
    }
}
