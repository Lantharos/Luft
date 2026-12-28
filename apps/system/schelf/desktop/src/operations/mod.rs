pub mod bus;
mod order;

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use luft_app::{Commands, Empty, Events};
use luft_software::progress::Progress;
use luft_software::task::{Cancel, Task};
use sabine::{AppEvent, SabineWindow};
use serde::{Deserialize, Serialize};
use specta::Type;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};

use order::runnable;
use schelf_core::operations::{Action, Job, OperationState, Outcome, Request};
use schelf_core::updates;

const OPERATIONS: AppEvent<Vec<Operation>> = AppEvent::new("schelf.operations");
const LIBRARY: AppEvent<Finished> = AppEvent::new("schelf.library");
const AT_ONCE: usize = 3;
const PROGRESS_INTERVAL: Duration = Duration::from_millis(120);

#[derive(Serialize, Clone, Type)]
#[serde(rename_all = "camelCase")]
pub struct Operation {
    id: u64,
    key: String,
    members: Vec<String>,
    title: String,
    action: Action,
    state: OperationState,
    progress: Option<Progress>,
    error: Option<String>,
}

struct Entry {
    operation: Operation,
    job: Job,
    cancel: Cancel,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
struct Finished {
    keys: Vec<String>,
    action: Action,
    succeeded: bool,
}

pub enum Notice {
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

#[derive(Deserialize, Type)]
struct Id {
    id: u64,
}

#[derive(Clone)]
pub struct Queue(Arc<Inner>);

enum Listener {
    Window(Events),
    Native(Box<dyn Fn(Activity<'_>) + Send + Sync>),
}

pub enum Activity<'a> {
    List(Vec<Operation>),
    Notice(&'a Notice),
}

struct Inner {
    events: Listener,
    entries: Mutex<Vec<Entry>>,
    wake: Condvar,
    settled: Condvar,
    next: AtomicU64,
    notices: Mutex<Option<UnboundedSender<Notice>>>,
}

impl Queue {
    pub fn start(events: Events) -> Self {
        Self::with_listener(Listener::Window(events))
    }

    pub fn observe(listener: impl Fn(Activity<'_>) + Send + Sync + 'static) -> Self {
        Self::with_listener(Listener::Native(Box::new(listener)))
    }

    fn with_listener(events: Listener) -> Self {
        let queue = Self(Arc::new(Inner {
            events,
            entries: Mutex::new(Vec::new()),
            wake: Condvar::new(),
            settled: Condvar::new(),
            next: AtomicU64::new(1),
            notices: Mutex::new(None),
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

    pub fn notices(&self) -> UnboundedReceiver<Notice> {
        let (sender, receiver) = unbounded_channel();
        *self
            .0
            .notices
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(sender);
        receiver
    }

    fn notify(&self, notice: Notice) {
        if let Listener::Native(listener) = &self.0.events {
            listener(Activity::Notice(&notice));
        }
        if let Some(sender) = self
            .0
            .notices
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .as_ref()
        {
            let _ = sender.send(notice);
        }
    }

    fn snapshot(entries: &[Entry]) -> Vec<Operation> {
        entries
            .iter()
            .map(|entry| entry.operation.clone())
            .collect()
    }

    pub fn publish(&self) {
        let operations = Self::snapshot(&self.entries());
        match &self.0.events {
            Listener::Window(events) => {
                events.emit(OPERATIONS, operations);
            }
            Listener::Native(listener) => listener(Activity::List(operations)),
        }
        self.0.settled.notify_all();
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
                    let previous = entry.operation.progress;
                    let progress = steady(previous, progress);
                    let same_stage =
                        previous.is_some_and(|previous| previous.stage == progress.stage);
                    if same_stage && last.elapsed() < PROGRESS_INTERVAL {
                        return;
                    }
                    entry.operation.progress = Some(progress);
                    progress
                };
                *last = Instant::now();
                self.publish();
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
            let finished = {
                let mut entries = self.entries();
                let position = entries.iter().position(|entry| entry.operation.id == id);
                let finished = position.map(|position| {
                    let operation = &entries[position].operation;
                    Finished {
                        keys: std::iter::once(operation.key.clone())
                            .chain(operation.members.iter().cloned())
                            .collect(),
                        action: operation.action,
                        succeeded: outcome == Outcome::Done,
                    }
                });
                match (outcome, position) {
                    (Outcome::Failed, Some(position)) => {
                        entries[position].operation.state = OperationState::Failed;
                        entries[position].operation.error.clone_from(&error);
                    }
                    (_, Some(position)) => {
                        entries.remove(position);
                    }
                    _ => {}
                }
                finished
            };
            self.0.wake.notify_all();
            self.publish();
            self.notify(Notice::Finished { id, outcome, error });
            if let Some(finished) = finished {
                if finished.succeeded && finished.action != Action::Install {
                    updates::installed(&finished.keys);
                }
                if let Listener::Window(events) = &self.0.events {
                    events.emit(LIBRARY, finished);
                }
            }
        }
    }

    pub fn enqueue(&self, request: Request) -> Result<u64, String> {
        self.submit(request, Cancel::default(), |_| {})
    }

    pub fn submit(
        &self,
        Request {
            key,
            title,
            job,
            members,
        }: Request,
        cancel: Cancel,
        started: impl FnOnce(u64),
    ) -> Result<u64, String> {
        let id = self.0.next.fetch_add(1, Ordering::Relaxed);
        started(id);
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
                progress: None,
                error: None,
            },
            job,
            cancel,
        });
        drop(entries);
        self.0.wake.notify_one();
        self.publish();
        self.notify(Notice::Changed {
            id,
            state: OperationState::Queued,
            progress: None,
        });
        Ok(id)
    }

    fn cancel(&self, Id { id }: Id) -> Result<(), String> {
        self.stop(id);
        Ok(())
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

pub fn register(window: SabineWindow, queue: &Queue) -> SabineWindow {
    window
        .bridge_event(&OPERATIONS)
        .bridge_event(&LIBRARY)
        .with("operations_list", queue, |queue, Empty {}| {
            Ok(Queue::snapshot(&queue.entries()))
        })
        .with("operations_start", queue, Queue::enqueue)
        .with("operations_cancel", queue, Queue::cancel)
}
