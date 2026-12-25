use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use luft_dbus_macros::introspect;
use rusqlite::InterruptHandle;
use tokio::sync::Semaphore;
use zbus::{fdo, interface};

use crate::contents::{Store, words};
use crate::index::{Shared, Wake};

pub const NAME: &str = "com.lantharos.Search";
pub const PATH: &str = "/com/lantharos/Search";
const MOST_RESULTS: u32 = 50;
static NAME_SEARCH: Semaphore = Semaphore::const_new(1);

pub struct Search {
    pub names: Shared,
    store: Arc<Mutex<Store>>,
    interrupt: InterruptHandle,
    newest_text: Arc<AtomicU64>,
    pub wake: Wake,
}

impl Search {
    pub fn new(names: Shared, store: Store, wake: Wake) -> Self {
        Self {
            names,
            interrupt: store.interrupt_handle(),
            store: Arc::new(Mutex::new(store)),
            newest_text: Arc::default(),
            wake,
        }
    }
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.as_secs() as i64)
}

#[introspect]
#[interface(name = "com.lantharos.Search")]
impl Search {
    async fn find(&self, query: String, limit: u32) -> fdo::Result<Vec<(String, bool, f64)>> {
        let _permit = NAME_SEARCH.acquire().await.unwrap();
        let names = self.names.read().unwrap().clone();
        tokio::task::spawn_blocking(move || {
            names
                .find(&query, limit.min(MOST_RESULTS) as usize, now())
                .into_iter()
                .map(|hit| (hit.path, hit.folder, f64::from(hit.score)))
                .collect()
        })
        .await
        .map_err(|error| fdo::Error::Failed(error.to_string()))
    }

    async fn find_text(&self, query: String, limit: u32) -> fdo::Result<Vec<(String, String)>> {
        let store = self.store.clone();
        let newest = self.newest_text.clone();
        let asked = newest.fetch_add(1, Ordering::SeqCst) + 1;
        self.interrupt.interrupt();
        let found = tokio::task::spawn_blocking(move || {
            let store = store.lock().unwrap();
            let superseded = || newest.load(Ordering::SeqCst) != asked;
            if superseded() {
                return Ok(Vec::new());
            }
            match store.search(&words(&query), limit.min(MOST_RESULTS) as usize) {
                Ok(mut found) => {
                    found.retain(|(path, _)| Path::new(path).exists());
                    Ok(found)
                }
                Err(_) if superseded() => Ok(Vec::new()),
                Err(error) => Err(error),
            }
        })
        .await
        .map_err(|error| fdo::Error::Failed(error.to_string()))?;
        found.map_err(|error: rusqlite::Error| fdo::Error::Failed(error.to_string()))
    }

    fn refresh(&self) {
        self.wake.request();
    }
}
