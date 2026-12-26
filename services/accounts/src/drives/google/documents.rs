use std::fs;
use std::path::{Path, PathBuf};

use anyhow::Result;
use luft_accounts::types::{Document, ExportFormat};
use luft_i18n::t;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use super::changes::announce;
use super::tree::{MY_DRIVE, SHARED_DRIVES, SHARED_WITH_ME, shown};
use super::{blocking, file, folder};
use crate::L10N;
use crate::bus::Error;
use crate::hub::Hub;
use crate::providers::google::{self, Change, File};
use crate::store::Record;

const DRIVE: &str = "https://drive.google.com";

fn open_address(id: &str) -> String {
    format!("{DRIVE}/open?id={id}")
}

fn seconds(time: Option<&str>) -> u64 {
    time.and_then(|time| OffsetDateTime::parse(time, &Rfc3339).ok())
        .map_or(0, |time| time.unix_timestamp().max(0) as u64)
}

pub async fn documents(hub: &Hub, record: &Record, relative: &str) -> Result<Vec<Document>> {
    let tree = hub.google.tree(&record.id)?;
    let mut tree = tree.lock().await;
    let place = folder(hub, &record.id, &mut tree, relative).await?;
    Ok(tree
        .items(&place)
        .unwrap_or_default()
        .iter()
        .filter_map(|item| {
            let (kind, target) = item.document()?;
            let link = match (&item.web_view_link, target == item.id) {
                (Some(link), true) => link.clone(),
                _ => open_address(target),
            };
            Some(Document {
                name: shown(&item.name),
                kind,
                modified: seconds(item.modified_time.as_deref()),
                link,
                formats: kind.formats().to_vec(),
            })
        })
        .collect())
}

fn free_name(folder: &Path, stem: &str, extension: &str) -> PathBuf {
    (1..)
        .map(|number| match number {
            1 => folder.join(format!("{stem}.{extension}")),
            number => folder.join(format!("{stem} ({number}).{extension}")),
        })
        .find(|path| !path.exists())
        .expect("some number is free")
}

/// Saves a copy of a Google document into `to` and says where it went.
pub async fn export(
    hub: &Hub,
    record: &Record,
    relative: &str,
    format: ExportFormat,
    to: PathBuf,
) -> Result<PathBuf> {
    let found = {
        let tree = hub.google.tree(&record.id)?;
        let mut tree = tree.lock().await;
        file(hub, &record.id, &mut tree, relative).await?
    };
    let (kind, id) = found
        .document()
        .ok_or_else(|| Error::Gone(t!(L10N, "document-not-one")))?;
    let (types, extension) = google::export_type(kind, format)
        .ok_or_else(|| Error::Failed(t!(L10N, "document-format")))?;
    let id = id.to_owned();
    let stem = shown(&found.name);
    blocking(hub, &record.id, move |access| {
        let partial = to.join(format!(".{stem}.{extension}.part"));
        let saved = google::export(access, &id, types, &partial).and_then(|()| {
            let target = free_name(&to, &stem, extension);
            fs::rename(&partial, &target)?;
            Ok(target)
        });
        if saved.is_err() {
            let _ = fs::remove_file(&partial);
        }
        saved
    })
    .await
}

async fn change(
    hub: &Hub,
    record: &Record,
    relative: &str,
    edit: impl FnOnce(&str, &str) -> Result<File> + Send + 'static,
) -> Result<()> {
    let tree = hub.google.tree(&record.id)?;
    let mut tree = tree.lock().await;
    let id = file(hub, &record.id, &mut tree, relative).await?.id;
    let changed = id.clone();
    let updated = blocking(hub, &record.id, move |access| edit(access, &changed)).await?;
    let touched = tree.apply(&Change {
        change_type: None,
        file_id: Some(id),
        removed: false,
        file: Some(updated),
    });
    drop(tree);
    announce(hub, record, touched).await;
    Ok(())
}

pub async fn rename(hub: &Hub, record: &Record, relative: &str, name: String) -> Result<()> {
    change(hub, record, relative, move |access, id| {
        google::rename(access, id, &name)
    })
    .await
}

pub async fn trash(hub: &Hub, record: &Record, relative: &str) -> Result<()> {
    change(hub, record, relative, google::trash).await
}

/// The page for a file or folder on drive.google.com.
pub async fn link(hub: &Hub, record: &Record, relative: &str) -> Result<String> {
    let top = match relative {
        "" => Some("my-drive"),
        MY_DRIVE => Some("my-drive"),
        SHARED_WITH_ME => Some("shared-with-me"),
        SHARED_DRIVES => Some("shared-drives"),
        _ => None,
    };
    if let Some(top) = top {
        return Ok(format!("{DRIVE}/drive/{top}"));
    }
    let tree = hub.google.tree(&record.id)?;
    let mut tree = tree.lock().await;
    if let Some(shared) = relative
        .strip_prefix(SHARED_DRIVES)
        .and_then(|rest| rest.strip_prefix('/'))
        && let Some(drive) = tree.shared.iter().find(|drive| drive.name == shared)
    {
        return Ok(format!("{DRIVE}/drive/folders/{}", drive.id));
    }
    let found = file(hub, &record.id, &mut tree, relative).await?;
    Ok(found
        .web_view_link
        .unwrap_or_else(|| open_address(&found.id)))
}

/// Lets anyone with the link see a file or folder, and gives the link.
pub async fn share(hub: &Hub, record: &Record, relative: &str) -> Result<String> {
    let id = {
        let tree = hub.google.tree(&record.id)?;
        let mut tree = tree.lock().await;
        let found = file(hub, &record.id, &mut tree, relative).await?;
        found
            .document()
            .map_or(found.id.clone(), |(_, id)| id.to_owned())
    };
    let shared = id.clone();
    blocking(hub, &record.id, move |access| {
        google::share(access, &shared)
    })
    .await?;
    link(hub, record, relative).await
}
