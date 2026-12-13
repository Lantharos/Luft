use std::sync::Arc;

use super::blocking;
use super::tree::shared_names;
use crate::drives::{attach, union};
use crate::hub::Hub;
use crate::providers::google;
use crate::store::Record;

/// Forgets what rclone knows of the folders that changed and tells apps
/// showing them.
pub async fn announce(hub: &Hub, record: &Record, mut touched: Vec<String>) {
    if touched.is_empty() {
        return;
    }
    touched.sort();
    touched.dedup();
    let union = union(&record.id);
    for folder in &touched {
        let _ = hub.rclone.forget(&union, folder).await;
    }
    let root = hub.paths.cloud.join(&record.name);
    hub.folders_changed(
        touched
            .iter()
            .map(|folder| root.join(folder).to_string_lossy().into_owned())
            .collect(),
    )
    .await;
}

/// Brings in what changed in the drive since it was last asked.
pub async fn poll(hub: &Arc<Hub>, account: &str) {
    let Some(record) = hub.records().get(account).cloned() else {
        return;
    };
    let Ok(tree) = hub.google.tree(account) else {
        return;
    };
    let token = tree.lock().await.page_token.clone();
    let polled = blocking(hub, account, move |access| google::changes(access, &token)).await;
    let (changes, next) = match polled {
        Ok(polled) => polled,
        Err(error) => {
            eprintln!("Couldn't follow the changes in {}: {error:#}", record.name);
            return;
        }
    };
    let mut held = tree.lock().await;
    let touched = changes
        .iter()
        .flat_map(|change| held.apply(change))
        .collect();
    let shared_drives_changed = changes.iter().any(google::Change::about_shared_drives);
    let shared = held.shared.clone();
    held.page_token = next;
    drop(held);
    announce(hub, &record, touched).await;
    if shared_drives_changed {
        follow_shared_drives(hub, &record, shared).await;
    }
}

async fn follow_shared_drives(hub: &Arc<Hub>, record: &Record, before: Vec<super::tree::Shared>) {
    let now = match blocking(hub, &record.id, google::shared_drives).await {
        Ok(drives) => shared_names(drives),
        Err(error) => {
            eprintln!(
                "Couldn't list the shared drives of {}: {error:#}",
                record.name
            );
            return;
        }
    };
    if now != before {
        let hub = hub.clone();
        let account = record.id.clone();
        tokio::spawn(async move { attach(&hub, &account).await });
    }
}
