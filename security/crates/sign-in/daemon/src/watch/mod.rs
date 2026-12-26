mod nodes;
mod record;
mod unplug;

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use luft_dbus::idle::Idle;
use luft_policy::{Policy, TakenOut};
use zbus::Connection;

use crate::card::pcsc::{Change, Readers, reader_named};
use crate::sessions;
use crate::store::Store;
pub use nodes::Nodes;
pub use record::SignedIn;
use unplug::Unplug;
pub use unplug::device as key_device;

#[derive(Clone)]
enum Armed {
    Card(Arc<Readers>),
    Key(Arc<Unplug>),
}

impl Armed {
    fn stop(&self) {
        match self {
            Self::Card(readers) => readers.stop(),
            Self::Key(unplug) => unplug.stop(),
        }
    }

    fn is(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::Card(one), Self::Card(other)) => Arc::ptr_eq(one, other),
            (Self::Key(one), Self::Key(other)) => Arc::ptr_eq(one, other),
            _ => false,
        }
    }
}

fn locks(uid: u32, id: &str) -> bool {
    Store::system().person(uid).is_ok_and(|person| {
        person
            .keys
            .iter()
            .any(|key| key.id == id && key.lock_on_removal)
    })
}

/// The cards and keys someone signed in or unlocked with whose removal
/// locks every session of theirs, or signs them out when the policy says
/// so: always a card, and a key when they chose so for it. What each person signed in with last is kept in `/run`, so a
/// service that started again watches it again.
#[derive(Default)]
pub struct Watches {
    armed: Mutex<HashMap<u32, Armed>>,
}

impl Watches {
    pub fn signed_in(
        self: &Arc<Self>,
        uid: u32,
        signed_in: SignedIn,
        connection: &Connection,
        idle: &Arc<Idle>,
    ) {
        if let Err(error) = record::save(uid, &signed_in) {
            eprintln!("Couldn't keep what signed in: {error}");
        }
        match signed_in {
            SignedIn::SmartCard { reader, .. } => self.watch_card(uid, reader, connection, idle),
            SignedIn::SecurityKey { id, node, device } if locks(uid, &id) => {
                self.watch_key(uid, node, device, connection, idle);
            }
            SignedIn::SecurityKey { .. } => self.disarm(uid),
        }
    }

    /// Follows the switch for key `id`, when that key is what `uid` signed in with.
    pub fn key_changed(
        self: &Arc<Self>,
        uid: u32,
        id: &str,
        connection: &Connection,
        idle: &Arc<Idle>,
    ) {
        let Some(SignedIn::SecurityKey {
            id: signed_in,
            node,
            device,
        }) = record::load(uid)
        else {
            return;
        };
        if signed_in != id {
            return;
        }
        if locks(uid, id) && unplug::present(&node, &device) {
            self.watch_key(uid, node, device, connection, idle);
        } else if matches!(self.armed().get(&uid), Some(Armed::Key(_))) {
            self.disarm(uid);
        }
    }

    /// Watches again what each signed-in person signed in with, and locks
    /// right away when it came out while nothing watched.
    pub async fn rearm(self: &Arc<Self>, connection: &Connection, idle: &Arc<Idle>) {
        for (uid, signed_in) in record::all() {
            if !sessions::signed_in(connection, uid).await.unwrap_or(true) {
                record::forget(uid);
                continue;
            }
            match signed_in {
                SignedIn::SmartCard { reader, .. } => {
                    self.watch_card(uid, reader, connection, idle)
                }
                SignedIn::SecurityKey { id, node, device } if unplug::present(&node, &device) => {
                    if locks(uid, &id) {
                        self.watch_key(uid, node, device, connection, idle);
                    }
                }
                SignedIn::SecurityKey { id, .. } => {
                    record::forget(uid);
                    if locks(uid, &id) {
                        lock(connection, uid, "key").await;
                    }
                }
            }
        }
    }

    fn watch_card(
        self: &Arc<Self>,
        uid: u32,
        reader: String,
        connection: &Connection,
        idle: &Arc<Idle>,
    ) {
        let Some(readers) = Readers::connect().map(Arc::new) else {
            eprintln!("Couldn't reach pcscd to notice the card coming out");
            return;
        };
        let waiting = readers.clone();
        self.watch(
            uid,
            Armed::Card(readers),
            "card",
            connection,
            idle,
            move || {
                reader_named(&waiting.names(), &reader)
                    .cloned()
                    .is_none_or(|reader| {
                        matches!(
                            waiting.wait_for_removal(&reader),
                            Change::CardGone | Change::ReaderGone
                        )
                    })
            },
        );
    }

    fn watch_key(
        self: &Arc<Self>,
        uid: u32,
        node: String,
        device: String,
        connection: &Connection,
        idle: &Arc<Idle>,
    ) {
        let unplug = match Unplug::new() {
            Ok(unplug) => Arc::new(unplug),
            Err(error) => {
                eprintln!("Couldn't watch for the key coming out: {error}");
                return;
            }
        };
        let waiting = unplug.clone();
        self.watch(
            uid,
            Armed::Key(unplug),
            "key",
            connection,
            idle,
            move || {
                waiting.wait(&node, &device).unwrap_or_else(|error| {
                    eprintln!("Stopped watching for the key coming out: {error}");
                    false
                })
            },
        );
    }

    /// Runs `gone` until the card or key comes out, then locks `uid`'s
    /// sessions, unless something newer took over the watch first.
    fn watch(
        self: &Arc<Self>,
        uid: u32,
        armed: Armed,
        what: &'static str,
        connection: &Connection,
        idle: &Arc<Idle>,
        gone: impl FnOnce() -> bool + Send + 'static,
    ) {
        if let Some(earlier) = self.armed().insert(uid, armed.clone()) {
            earlier.stop();
        }
        let watches = self.clone();
        let connection = connection.clone();
        let idle = idle.clone();
        tokio::spawn(async move {
            let _activity = idle.hold();
            let gone = tokio::task::spawn_blocking(gone).await.unwrap_or(false);
            let current = {
                let mut armed_now = watches.armed();
                let current = armed_now.get(&uid).is_some_and(|now| now.is(&armed));
                if current {
                    armed_now.remove(&uid);
                }
                current
            };
            if gone && current {
                record::forget(uid);
                lock(&connection, uid, what).await;
            }
        });
    }

    fn disarm(&self, uid: u32) {
        if let Some(armed) = self.armed().remove(&uid) {
            armed.stop();
        }
    }

    fn armed(&self) -> MutexGuard<'_, HashMap<u32, Armed>> {
        self.armed.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

async fn lock(connection: &Connection, uid: u32, what: &str) {
    let sign_out = Policy::load().sign_in.taken_out == Some(TakenOut::SignOut);
    if let Err(error) = sessions::lock(connection, uid, sign_out).await {
        eprintln!("Couldn't lock the screen after the {what} came out: {error}");
    }
}
