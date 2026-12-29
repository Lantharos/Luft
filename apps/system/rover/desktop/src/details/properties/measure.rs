use std::os::unix::fs::MetadataExt;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::thread;
use std::time::Duration;

use ignore::{WalkBuilder, WalkState};
use luft_app::Events;
use parking_lot::Mutex;
use rustc_hash::FxHashSet;
use serde::Serialize;
use specta::Type;

use super::scope::{self, Scope};
use crate::app::events::MEASURE_PROGRESS;
use crate::locations::drives;

const REPORT_INTERVAL: Duration = Duration::from_millis(120);
const LINKED_SHARDS: usize = 32;

#[derive(Default)]
struct Totals {
    bytes: AtomicU64,
    files: AtomicU64,
    folders: AtomicU64,
}

#[derive(Default)]
struct Linked([Mutex<FxHashSet<(u64, u64)>>; LINKED_SHARDS]);

impl Linked {
    fn first_sight(&self, device: u64, inode: u64) -> bool {
        self.0[inode as usize % LINKED_SHARDS]
            .lock()
            .insert((device, inode))
    }
}

#[derive(Serialize, Type)]
pub struct Measurement {
    id: u64,
    bytes: u64,
    files: u64,
    folders: u64,
    done: bool,
}

#[derive(Clone)]
pub struct Measurements {
    inner: Arc<Inner>,
}

struct Inner {
    emit: Box<dyn Fn(Measurement) + Send + Sync>,
    next_id: AtomicU64,
    active: Mutex<Vec<(u64, Arc<AtomicBool>)>>,
}

impl Measurements {
    pub fn new(events: Events) -> Self {
        Self::observed(move |value| {
            events.emit(MEASURE_PROGRESS, value);
        })
    }

    pub fn observed(report: impl Fn(Measurement) + Send + Sync + 'static) -> Self {
        Self {
            inner: Arc::new(Inner {
                emit: Box::new(report),
                next_id: AtomicU64::new(1),
                active: Mutex::default(),
            }),
        }
    }

    pub fn start(&self, paths: Vec<String>) -> u64 {
        let id = self.inner.next_id.fetch_add(1, Ordering::Relaxed);
        let cancelled = Arc::new(AtomicBool::new(false));
        self.inner.active.lock().push((id, cancelled.clone()));
        let inner = self.inner.clone();
        thread::spawn(move || {
            inner.run(id, paths, &cancelled);
            inner.active.lock().retain(|(active, _)| *active != id);
        });
        id
    }

    pub fn cancel(&self, id: u64) {
        for (_, cancelled) in self
            .inner
            .active
            .lock()
            .iter()
            .filter(|(active, _)| *active == id)
        {
            cancelled.store(true, Ordering::Release);
        }
    }
}

impl Inner {
    fn run(&self, id: u64, paths: Vec<String>, cancelled: &AtomicBool) {
        let scope = scope::plan(
            paths.iter().map(|path| scope::resolve(path)).collect(),
            &drives::mount_table(),
        );
        let totals = Totals::default();
        let finished = AtomicBool::new(false);
        thread::scope(|threads| {
            let reporter = threads.spawn(|| {
                loop {
                    thread::park_timeout(REPORT_INTERVAL);
                    if finished.load(Ordering::Acquire) || cancelled.load(Ordering::Acquire) {
                        return;
                    }
                    self.report(id, &totals, false);
                }
            });
            walk(scope, &totals, cancelled);
            finished.store(true, Ordering::Release);
            reporter.thread().unpark();
        });
        if !cancelled.load(Ordering::Acquire) {
            self.report(id, &totals, true);
        }
    }

    fn report(&self, id: u64, totals: &Totals, done: bool) {
        (self.emit)(Measurement {
            id,
            bytes: totals.bytes.load(Ordering::Relaxed),
            files: totals.files.load(Ordering::Relaxed),
            folders: totals.folders.load(Ordering::Relaxed),
            done,
        });
    }
}

fn walk(scope: Scope, totals: &Totals, cancelled: &AtomicBool) {
    let Some((first, rest)) = scope.roots.split_first() else {
        return;
    };
    let mut builder = WalkBuilder::new(first);
    for path in rest {
        builder.add(path);
    }
    if !scope.skipped.is_empty() {
        let skipped = scope.skipped;
        builder.filter_entry(move |entry| {
            !entry.file_type().is_some_and(|kind| kind.is_dir()) || !skipped.contains(entry.path())
        });
    }
    let linked = Linked::default();
    builder
        .standard_filters(false)
        .follow_links(false)
        .threads(thread::available_parallelism().map_or(4, usize::from))
        .build_parallel()
        .run(|| {
            let linked = &linked;
            Box::new(move |entry| {
                if cancelled.load(Ordering::Relaxed) {
                    return WalkState::Quit;
                }
                let Ok(entry) = entry else {
                    return WalkState::Continue;
                };
                if entry.file_type().is_some_and(|kind| kind.is_dir()) {
                    if entry.depth() > 0 {
                        totals.folders.fetch_add(1, Ordering::Relaxed);
                    }
                } else if let Ok(metadata) = entry.metadata()
                    && (metadata.nlink() < 2 || linked.first_sight(metadata.dev(), metadata.ino()))
                {
                    totals.files.fetch_add(1, Ordering::Relaxed);
                    totals.bytes.fetch_add(metadata.len(), Ordering::Relaxed);
                }
                WalkState::Continue
            })
        });
}
