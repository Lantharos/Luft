pub mod bus;
mod order;

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use luft_software::progress::Progress;
use luft_software::task::{Cancel, Task};
use serde::Serialize;
use specta::Type;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};

use order::runnable;
use schelf_core::operations::{Action, Job, OperationState, Outcome, Request};
use schelf_core::updates;

const AT_ONCE: usize = 3;
const PROGRESS_INTERVAL: Duration = Duration::from_millis(120);

/// Something being installed, updated or removed, or that failed to be.
#[derive(Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct Operation {
    id: u64,
    key: String,
    members: Vec<String>,
    title: String,
    action: Action,
    state: OperationState,
    error: Option<String>,
}

struct Entry {
    operation: Operation,
    progress: Option<Progress>,
    job: Job,
    cancel: Cancel,
}

/// What the queue tells those that listen to it.
#[derive(Clone)]
pub enum Notice {
    /// Work was added, started, failed or ended.
    Listed(Vec<Operation>),
    Changed {
        id: u64,
        state: OperationState,
        progress: Option<Progress>,
    },
    Finished {
        id: u64,
        outcome: Outcome,
        error: Option<String>,
    },
}

/// The work of this process, a few jobs at a time.
#[derive(Clone)]
pub struct Queue(Arc<Inner>);

struct Inner {
    entries: Mutex<Vec<Entry>>,
    wake: Condvar,
    settled: Condvar,
    next: AtomicU64,
    listeners: Mutex<Vec<UnboundedSender<Notice>>>,
}

impl Queue {
    pub fn start() -> Self {
        let queue = Self(Arc::new(Inner {
            entries: Mutex::new(Vec::new()),
            wake: Condvar::new(),
            settled: Condvar::new(),
            next: AtomicU64::new(1),
            listeners: Mutex::default(),
        }));
        for _ in 0..AT_ONCE {
            let worker = queue.clone();
            std::thread::Builder::new()
                .name("operations".into())
                .spawn(move || worker.work())
                .expect("the operations worker starts");
        }
        queue
    }

    fn entries(&self) -> MutexGuard<'_, Vec<Entry>> {
        self.0
            .entries
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn listeners(&self) -> MutexGuard<'_, Vec<UnboundedSender<Notice>>> {
        self.0
            .listeners
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Everything that happens from now on, after what there is to do already.
    pub fn listen(&self) -> UnboundedReceiver<Notice> {
        let (sender, receiver) = unbounded_channel();
        let entries = self.entries();
        let _ = sender.send(Notice::Listed(snapshot(&entries)));
        self.listeners().push(sender);
        receiver
    }

    fn notify(&self, notice: Notice) {
        self.listeners()
            .retain(|listener| listener.send(notice.clone()).is_ok());
    }

    fn publish(&self) {
        let entries = self.entries();
        self.notify(Notice::Listed(snapshot(&entries)));
        self.0.settled.notify_all();
    }

    /// How far a job that runs has come.
    pub fn progress(&self, id: u64) -> Option<Progress> {
        self.entries()
            .iter()
            .find(|entry| entry.operation.id == id)?
            .progress
    }

    pub fn wait_until_settled(&self) {
        let entries = self.entries();
        drop(
            self.0
                .settled
                .wait_while(entries, |entries| {
                    entries
                        .iter()
                        .any(|entry| entry.operation.state != OperationState::Failed)
                })
                .unwrap_or_else(|poisoned| poisoned.into_inner()),
        );
    }

    fn next_job(&self) -> (u64, Job, Cancel) {
        let mut entries = self.entries();
        loop {
            if let Some(index) = runnable(&entries) {
                let entry = &mut entries[index];
                entry.operation.state = OperationState::Running;
                return (entry.operation.id, entry.job.clone(), entry.cancel.clone());
            }
            entries = self
                .0
                .wake
                .wait(entries)
                .unwrap_or_else(|poisoned| poisoned.into_inner());
        }
    }

    fn work(&self) {
        loop {
            let (id, job, cancel) = self.next_job();
            self.publish();
            self.notify(Notice::Changed {
                id,
                state: OperationState::Running,
                progress: None,
            });
            let last = Mutex::new(Instant::now() - PROGRESS_INTERVAL);
            let report = |progress: Progress| {
                let mut last = last.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
                let progress = {
                    let mut entries = self.entries();
                    let Some(entry) = entries.iter_mut().find(|entry| entry.operation.id == id)
                    else {
                        return;
                    };
                    let previous = entry.progress;
                    let progress = steady(previous, progress);
                    let same_stage =
                        previous.is_some_and(|previous| previous.stage == progress.stage);
                    if same_stage && last.elapsed() < PROGRESS_INTERVAL {
                        return;
                    }
                    entry.progress = Some(progress);
                    progress
                };
                *last = Instant::now();
                self.notify(Notice::Changed {
                    id,
                    state: OperationState::Running,
                    progress: Some(progress),
                });
            };
            let result = job.run(Task {
                report: &report,
                cancel: &cancel,
            });
            let outcome = match &result {
                Ok(()) => Outcome::Done,
                Err(_) if cancel.is_cancelled() => Outcome::Cancelled,
                Err(_) => Outcome::Failed,
            };
            let error = result.err();
            let done = {
                let mut entries = self.entries();
                match entries.iter().position(|entry| entry.operation.id == id) {
                    Some(position) if outcome == Outcome::Failed => {
                        let operation = &mut entries[position].operation;
                        operation.state = OperationState::Failed;
                        operation.error.clone_from(&error);
                        None
                    }
                    Some(position) => Some(entries.remove(position).operation),
                    None => None,
                }
            };
            self.0.wake.notify_all();
            self.publish();
            self.notify(Notice::Finished { id, outcome, error });
            if outcome == Outcome::Done
                && let Some(Operation {
                    key,
                    mut members,
                    action,
                    ..
                }) = done
                && action != Action::Install
            {
                members.push(key);
                updates::installed(&members);
            }
        }
    }

    /// Adds a job, which takes the place of the same one that failed, and gives its number.
    pub fn submit(
        &self,
        Request {
            key,
            title,
            job,
            members,
        }: Request,
    ) -> u64 {
        let id = self.0.next.fetch_add(1, Ordering::Relaxed);
        let mut entries = self.entries();
        entries.retain(|entry| {
            entry.operation.key != key || entry.operation.state != OperationState::Failed
        });
        entries.push(Entry {
            operation: Operation {
                id,
                key,
                members,
                title,
                action: job.action(),
                state: OperationState::Queued,
                error: None,
            },
            progress: None,
            job,
            cancel: Cancel::default(),
        });
        drop(entries);
        self.0.wake.notify_one();
        self.publish();
        self.notify(Notice::Changed {
            id,
            state: OperationState::Queued,
            progress: None,
        });
        id
    }

    pub fn stop(&self, id: u64) {
        let cancel = {
            let mut entries = self.entries();
            let position = entries.iter().position(|entry| entry.operation.id == id);
            match position.map(|position| (position, entries[position].operation.state)) {
                Some((position, OperationState::Queued)) => {
                    entries.remove(position);
                    self.0.wake.notify_all();
                    self.notify(Notice::Finished {
                        id,
                        outcome: Outcome::Cancelled,
                        error: None,
                    });
                    None
                }
                Some((position, OperationState::Failed)) => {
                    entries.remove(position);
                    None
                }
                Some((position, OperationState::Running)) => Some(entries[position].cancel.clone()),
                None => None,
            }
        };
        if let Some(cancel) = cancel {
            cancel.cancel();
        }
        self.publish();
    }
}

fn snapshot(entries: &[Entry]) -> Vec<Operation> {
    entries
        .iter()
        .map(|entry| entry.operation.clone())
        .collect()
}

/// Progress that only goes forward while the same thing is being done.
fn steady(previous: Option<Progress>, next: Progress) -> Progress {
    match previous {
        Some(previous) if previous.stage == next.stage => {
            let fraction = match (previous.fraction, next.fraction) {
                (Some(before), Some(now)) => Some(before.max(now)),
                (before, now) => now.or(before),
            };
            Progress { fraction, ..next }
        }
        _ => next,
    }
}
