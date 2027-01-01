//! Small pictures of running machines' screens and what the machines take
//! from the computer, kept fresh only while an app watches and only for
//! machines that run, a few times a minute.

use std::collections::hash_map::DefaultHasher;
use std::collections::{HashMap, HashSet};
use std::hash::{Hash, Hasher};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::StreamExt;
use luft_machines::types::State;
use tokio::sync::Notify;
use zbus::fdo::DBusProxy;
use zbus::names::BusName;

use super::{Hub, THUMBNAIL};
use crate::memory::usage;
use crate::qemu::screen::{self, THUMBNAIL_WIDTH};

const EVERY: Duration = Duration::from_secs(3);

struct Kept {
    png: Vec<u8>,
    hash: u64,
}

#[derive(Default)]
pub struct Thumbnails {
    watchers: Mutex<HashSet<String>>,
    kept: Mutex<HashMap<String, Kept>>,
    watched: Notify,
}

impl Thumbnails {
    pub fn keep(&self, id: &str, png: Vec<u8>) {
        self.kept
            .lock()
            .unwrap()
            .insert(id.to_owned(), Kept { png, hash: 0 });
    }

    pub fn forget(&self, id: &str) {
        self.kept.lock().unwrap().remove(id);
    }

    pub fn watching(&self) -> bool {
        !self.watchers.lock().unwrap().is_empty()
    }

    /// The newest picture of a machine: the one kept fresh while it runs, or
    /// the one taken when it went to sleep.
    pub fn get(&self, hub: &Hub, id: &str) -> Option<Vec<u8>> {
        if let Some(kept) = self.kept.lock().unwrap().get(id) {
            return Some(kept.png.clone());
        }
        std::fs::read(hub.paths.machine(id).join(THUMBNAIL)).ok()
    }
}

pub fn unwatch(hub: &Hub, caller: &str) {
    hub.thumbnails.watchers.lock().unwrap().remove(caller);
    hub.quiet.notify_waiters();
}

/// Adds `caller` to those watching, until it calls Unwatch or leaves the bus.
pub async fn watch(hub: &Arc<Hub>, caller: String) -> zbus::Result<()> {
    if !hub
        .thumbnails
        .watchers
        .lock()
        .unwrap()
        .insert(caller.clone())
    {
        return Ok(());
    }
    hub.thumbnails.watched.notify_one();
    let proxy = DBusProxy::new(&hub.bus).await?;
    let mut gone = proxy
        .receive_name_owner_changed_with_args(&[(0, caller.as_str()), (2, "")])
        .await?;
    let still_there = proxy
        .name_has_owner(BusName::try_from(caller.as_str())?)
        .await?;
    let hub = hub.clone();
    tokio::spawn(async move {
        if still_there {
            gone.next().await;
        }
        unwatch(&hub, &caller);
    });
    Ok(())
}

async fn refresh(hub: &Hub, id: &str) {
    let Ok(Some(run)) = hub.run(id) else {
        return;
    };
    let Ok(screen) = run.screen().await else {
        return;
    };
    let unchanged = hub
        .thumbnails
        .kept
        .lock()
        .unwrap()
        .get(id)
        .map(|kept| kept.hash);
    let Ok(Ok(Some((png, hash)))) = tokio::task::spawn_blocking(move || {
        if screen.blank() {
            return anyhow::Ok(None);
        }
        let small = screen::shrink(&screen, THUMBNAIL_WIDTH)?;
        let mut hasher = DefaultHasher::new();
        small.rgb.hash(&mut hasher);
        let hash = hasher.finish();
        Ok((unchanged != Some(hash)).then(|| (screen::png(&small, true), hash)))
    })
    .await
    else {
        return;
    };
    hub.thumbnails
        .kept
        .lock()
        .unwrap()
        .insert(id.to_owned(), Kept { png, hash });
    hub.thumbnail_changed(id).await;
}

/// Keeps pictures and usage fresh while someone watches, and sleeps otherwise.
pub async fn run(hub: Arc<Hub>) {
    loop {
        while !hub.thumbnails.watching() {
            hub.thumbnails.watched.notified().await;
        }
        for id in hub.ids() {
            if hub.state(&id).is_ok_and(|state| state == State::Running) {
                refresh(&hub, &id).await;
                usage::refresh(&hub, &id).await;
            }
        }
        tokio::time::sleep(EVERY).await;
    }
}
