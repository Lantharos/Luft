mod refresh;
mod rules;
pub mod stat;
pub mod tree;
mod wake;
mod walk;
mod watch;

use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use crate::contents::Contents;
use crate::names::Names;
use tree::Tree;
use wake::Event;
pub use wake::Wake;

const ON_POWER: Duration = Duration::from_secs(5 * 60);
const ON_BATTERY: Duration = Duration::from_secs(15 * 60);
const SHORTEST_GAP: Duration = Duration::from_secs(5);
const BETWEEN_SLICES: Duration = Duration::from_secs(1);
const COALESCE: Duration = Duration::from_millis(100);

pub type Shared = Arc<RwLock<Arc<Names>>>;

pub struct Indexer {
    pub tree: Tree,
    pub contents: Contents,
    pub names: Shared,
    pub wake: Wake,
}

impl Indexer {
    fn refresh(&mut self, scan: bool) {
        let changes = self.tree.refresh(scan);
        if changes.names {
            let current = self.names.read().unwrap().clone();
            let snapshot = Arc::new(current.update(&self.tree));
            *self.names.write().unwrap() = snapshot;
        }
        self.contents.note(&self.tree, changes);
    }

    fn slice(&mut self) -> Option<Instant> {
        match self.contents.index(&self.tree, || self.wake.on_battery()) {
            Ok(false) => None,
            Ok(true) => Some(Instant::now() + BETWEEN_SLICES),
            Err(error) => {
                eprintln!("Couldn't index file contents: {error}");
                Some(Instant::now() + ON_POWER)
            }
        }
    }

    pub fn run(mut self) -> rustix::io::Result<()> {
        let mut last_scan = Instant::now();
        let mut files = Some(last_scan);
        let mut content = None;
        let mut requested = false;
        loop {
            let battery = self.wake.on_battery();
            let interval = if requested {
                SHORTEST_GAP
            } else if battery {
                ON_BATTERY
            } else {
                ON_POWER
            };
            let scan = self.tree.needs_scan().then_some(last_scan + interval);
            let now = Instant::now();
            let due = scan.is_some_and(|deadline| deadline <= now);
            if due || files.is_some_and(|deadline| deadline <= now) {
                self.refresh(due);
                files = None;
                content.get_or_insert(now);
                if due {
                    last_scan = Instant::now();
                    requested = false;
                }
                continue;
            }
            if !battery && content.is_some_and(|deadline| deadline <= now) {
                content = self.slice();
                continue;
            }
            let deadline = files
                .into_iter()
                .chain(scan)
                .chain(content.filter(|_| !battery))
                .min();
            let watcher = self.tree.watcher.fd().filter(|_| files.is_none());
            match self.wake.wait(watcher, deadline)? {
                Event::Files => files = Some(Instant::now() + COALESCE),
                Event::Request => requested = true,
                Event::Timeout => {}
            }
        }
    }
}
