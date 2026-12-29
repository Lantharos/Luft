use std::future::ready;
use std::pin::pin;
use std::time::Duration;

use futures_util::StreamExt;
use luft_app::Events;
use luft_app::dbus;
use luft_app::identity::permissions::{
    self, BACKGROUND_CLIPBOARD, DRIVES, FOLDERS, FULL_ACCESS, KEYRING_ITEMS,
};
use sabine::AppEvent;
use tokio::time::timeout;

use super::{AppAccess, read};

pub const CHANGED: AppEvent<Vec<AppAccess>> = AppEvent::new("apps.permissions");
const SETTLE: Duration = Duration::from_millis(120);
const TABLES: [&str; 7] = [
    "location",
    "devices",
    BACKGROUND_CLIPBOARD.table,
    FULL_ACCESS.table,
    KEYRING_ITEMS,
    FOLDERS.table,
    DRIVES,
];

pub fn watch(events: Events) {
    luft_app::spawn(async move {
        let _ = follow(false, |apps| {
            events.emit(CHANGED, apps);
        })
        .await;
    });
}

pub async fn observe(update: impl Fn(Vec<AppAccess>)) -> Result<(), String> {
    follow(true, update).await
}

async fn follow(initial: bool, update: impl Fn(Vec<AppAccess>)) -> Result<(), String> {
    let session = dbus::session().await?;
    let changes = permissions::changes(session)
        .await
        .map_err(super::explain)?;
    let mut changes = pin!(changes.filter(|table| ready(TABLES.contains(&table.as_str()))));
    if initial {
        update(read(session).await.map_err(super::explain)?);
    }
    while changes.next().await.is_some() {
        while let Ok(Some(_)) = timeout(SETTLE, changes.next()).await {}
        if let Ok(apps) = read(session).await {
            update(apps);
        }
    }
    Ok(())
}
