mod refresh;
mod rules;
pub mod stat;
pub mod tree;
mod walk;
mod watch;

use std::mem;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use crate::contents::Contents;
use crate::names::Names;
use tree::Tree;

const ON_POWER: Duration = Duration::from_secs(5 * 60);
const ON_BATTERY: Duration = Duration::from_secs(15 * 60);
const SHORTEST_GAP: Duration = Duration::from_secs(5);
const BETWEEN_SLICES: Duration = Duration::from_secs(1);

pub enum Wake {
    Searching,
    Power,
}

pub type Shared = Arc<RwLock<Arc<Names>>>;

pub struct Indexer {
    pub tree: Tree,
    pub contents: Contents,
    pub names: Shared,
    pub on_battery: Arc<AtomicBool>,
    pub wake: Receiver<Wake>,
}

impl Indexer {
    fn on_battery(&self) -> bool {
        self.on_battery.load(Ordering::Relaxed)
    }

    fn pass(&mut self) -> bool {
        let changes = self.tree.refresh();
        if changes.names {
            let snapshot = Arc::new(Names::build(&self.tree));
            let previous = mem::replace(&mut *self.names.write().unwrap(), snapshot);
            drop(previous);
        }
        self.contents.note(&self.tree, changes);
        if self.on_battery() {
            return false;
        }
        let on_battery = &self.on_battery;
        self.contents
            .index(&self.tree, || on_battery.load(Ordering::Relaxed))
            .unwrap_or_else(|error| {
                eprintln!("Couldn't index file contents: {error}");
                false
            })
    }

    fn wait(&self, since: Instant, unfinished: bool) -> bool {
        let interval = if unfinished {
            BETWEEN_SLICES
        } else if self.on_battery() {
            ON_BATTERY
        } else {
            ON_POWER
        };
        let mut deadline = since + interval;
        loop {
            match self
                .wake
                .recv_timeout(deadline.saturating_duration_since(Instant::now()))
            {
                Ok(Wake::Searching) if since.elapsed() < SHORTEST_GAP => {
                    deadline = deadline.min(since + SHORTEST_GAP)
                }
                Ok(_) | Err(RecvTimeoutError::Timeout) => return true,
                Err(RecvTimeoutError::Disconnected) => return false,
            }
        }
    }

    pub fn run(mut self) {
        loop {
            let unfinished = self.pass();
            if !self.wait(Instant::now(), unfinished) {
                return;
            }
        }
    }
}
