use std::os::unix::fs::MetadataExt;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::thread;
use std::time::Duration;

use ignore::{WalkBuilder, WalkState};
use parking_lot::Mutex;
use rustc_hash::FxHashSet;
use serde::Serialize;
use specta::Type;

use super::scope::{self, Scope};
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

/// How large files are together.
#[derive(Serialize, Type)]
pub struct Measurement {
    bytes: u64,
    files: u64,
    folders: u64,
}

impl Totals {
    fn measurement(&self) -> Measurement {
        Measurement {
            bytes: self.bytes.load(Ordering::Relaxed),
            files: self.files.load(Ordering::Relaxed),
            folders: self.folders.load(Ordering::Relaxed),
        }
    }
}

/// Adds up how large files are with everything inside them, and says how far it is on the way.
/// Nothing when it was cancelled.
pub fn measure(
    paths: &[String],
    cancelled: &AtomicBool,
    report: impl Fn(Measurement) + Send,
) -> Option<Measurement> {
    let scope = scope::plan(
        paths.iter().map(|path| scope::resolve(path)).collect(),
        &drives::mount_table(),
    );
    let totals = Totals::default();
    let finished = AtomicBool::new(false);
    thread::scope(|threads| {
        let (totals, finished) = (&totals, &finished);
        let reporter = threads.spawn(move || {
            loop {
                thread::park_timeout(REPORT_INTERVAL);
                if finished.load(Ordering::Acquire) || cancelled.load(Ordering::Acquire) {
                    return;
                }
                report(totals.measurement());
            }
        });
        walk(scope, totals, cancelled);
        finished.store(true, Ordering::Release);
        reporter.thread().unpark();
    });
    (!cancelled.load(Ordering::Acquire)).then(|| totals.measurement())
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
