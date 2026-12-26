use std::path::{Path, PathBuf};
use std::sync::Arc;

use anyhow::Context;
use luft_dbus_macros::introspect;
use luft_i18n::t;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, interface};

use luft_accounts::types::Provider;

use super::{Error, ROVER, SETTINGS, admit, json, parse};
use crate::hub::Hub;
use crate::providers::trouble::explained;
use crate::store::Record;
use crate::{L10N, drives};

pub struct Files {
    hub: Arc<Hub>,
}

impl Files {
    pub fn new(hub: Arc<Hub>) -> Self {
        Self { hub }
    }
}

impl Files {
    fn google(&self, path: &str) -> Result<(Record, String), Error> {
        let located = drives::locate(&self.hub, Path::new(path))?;
        if located.record.provider != Provider::Google {
            return Err(Error::Gone(t!(L10N, "document-not-one")));
        }
        Ok((located.record, located.relative))
    }
}

fn paths(paths: Vec<String>) -> Vec<PathBuf> {
    paths.into_iter().map(PathBuf::from).collect()
}

#[introspect]
#[interface(name = "com.lantharos.Accounts1.Files")]
impl Files {
    async fn drives(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SETTINGS, ROVER]).await?;
        Ok(json(&drives::snapshot(&self.hub)))
    }

    async fn states(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        folder: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SETTINGS, ROVER]).await?;
        let hub = self.hub.clone();
        let states = tokio::task::spawn_blocking(move || drives::states(&hub, Path::new(&folder)))
            .await
            .context("looking at the folder stopped unexpectedly")??;
        Ok(json(&states))
    }

    async fn keep(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        paths_to_keep: Vec<String>,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SETTINGS, ROVER]).await?;
        Ok(drives::keep(&self.hub, paths(paths_to_keep)).await?)
    }

    async fn free(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        paths_to_free: Vec<String>,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SETTINGS, ROVER]).await?;
        Ok(drives::free(&self.hub, paths(paths_to_free)).await?)
    }

    async fn share_link(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        path: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SETTINGS, ROVER]).await?;
        Ok(drives::share_link(&self.hub, Path::new(&path)).await?)
    }

    async fn web_address(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        path: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SETTINGS, ROVER]).await?;
        Ok(drives::web_address(&self.hub, Path::new(&path)).await?)
    }

    async fn dismiss_conflict(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        account: String,
        copy: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SETTINGS, ROVER]).await?;
        self.hub.records().edit(&account, |record| {
            record.conflicts.retain(|conflict| conflict.copy != copy)
        })?;
        self.hub.drives_changed().await;
        Ok(())
    }

    async fn documents(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        folder: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[ROVER]).await?;
        let (record, relative) = self.google(&folder)?;
        let documents = drives::google::documents(&self.hub, &record, &relative)
            .await
            .map_err(|error| explained(record.provider, error))?;
        Ok(json(&documents))
    }

    async fn export_document(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        path: String,
        format: String,
        folder: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[ROVER]).await?;
        let (record, relative) = self.google(&path)?;
        let format = parse(&format!("\"{format}\""))?;
        let saved =
            drives::google::export(&self.hub, &record, &relative, format, PathBuf::from(folder))
                .await
                .map_err(|error| explained(record.provider, error))?;
        Ok(saved.to_string_lossy().into_owned())
    }

    async fn rename_document(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        path: String,
        name: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[ROVER]).await?;
        if name.is_empty() || name.contains('/') {
            return Err(Error::Unreadable(t!(L10N, "document-name")));
        }
        let (record, relative) = self.google(&path)?;
        drives::google::rename(&self.hub, &record, &relative, name)
            .await
            .map_err(|error| explained(record.provider, error))
    }

    async fn trash_document(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        path: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[ROVER]).await?;
        let (record, relative) = self.google(&path)?;
        drives::google::trash(&self.hub, &record, &relative)
            .await
            .map_err(|error| explained(record.provider, error))
    }

    #[zbus(signal)]
    pub async fn drives_changed(emitter: &SignalEmitter<'_>) -> zbus::Result<()>;

    #[zbus(signal)]
    pub async fn folders_changed(
        emitter: &SignalEmitter<'_>,
        folders: Vec<String>,
    ) -> zbus::Result<()>;
}
