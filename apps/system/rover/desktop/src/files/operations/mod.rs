mod awake;
mod progress;

use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, RecvError, Sender};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use luft_app::Events;
use luft_i18n::t;
use parking_lot::{Condvar, Mutex, RwLock};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::app::events::OPERATIONS_CHANGED;
use crate::l10n::L10N;
use awake::Awake;
pub use progress::Progress;

const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(100);
const FINISHED_RETENTION_MS: i64 = 30_000;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Type)]
pub enum OperationType {
    Copy,
    Move,
    Delete,
    Trash,
    Compress,
    Extract,
    Encrypt,
    Decrypt,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Type)]
pub enum OperationStatus {
    InProgress,
    Paused,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Type)]
pub enum OperationPhase {
    Preparing,
    Copying,
    Moving,
    Deleting,
    Compressing,
    Extracting,
    Encrypting,
    Decrypting,
    Finalizing,
    Completed,
    SafeToEject,
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ConflictItem {
    pub path: String,
    pub name: String,
    pub is_dir: bool,
    pub mime_type: Option<String>,
    pub size: u64,
    pub modified: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct Conflict {
    pub source: ConflictItem,
    pub target: ConflictItem,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Type)]
#[serde(rename_all = "camelCase")]
pub enum Resolution {
    Replace,
    Merge,
    Skip,
    KeepBoth,
}

#[derive(Debug, Clone, Copy)]
pub struct Decision {
    pub resolution: Resolution,
    pub apply_to_all: bool,
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Operation {
    pub id: String,
    pub op_type: OperationType,
    pub status: OperationStatus,
    pub phase: OperationPhase,
    pub destination_label: Option<String>,
    pub destination_is_removable: bool,
    pub progress: f32,
    pub current_file: Option<String>,
    pub bytes_processed: u64,
    pub total_bytes: u64,
    pub items_processed: usize,
    pub total_items: usize,
    pub conflict: Option<Conflict>,
    pub error: Option<String>,
    pub full: Option<String>,
    pub created: Vec<String>,
    pub left_out: usize,
    pub stoppable: bool,
    pub started_at: i64,
    pub completed_at: Option<i64>,
}

impl Operation {
    fn is_finished(&self) -> bool {
        self.completed_at.is_some()
    }
}

#[derive(Clone)]
pub struct OperationsQueue {
    inner: Arc<Inner>,
}

enum Sink {
    Window(Events),
    Native(Box<dyn Fn(&Operation) + Send + Sync>),
}

struct Inner {
    operations: RwLock<Vec<Operation>>,
    decisions: Mutex<HashMap<String, Sender<Decision>>>,
    pausing: Mutex<()>,
    unpaused: Condvar,
    sink: Sink,
    awake: Awake,
    last_emit: Mutex<Instant>,
    next_id: AtomicU64,
    cancelled_before_start: AtomicBool,
}

impl OperationsQueue {
    pub fn new(events: Events) -> Self {
        Self::with_sink(Sink::Window(events))
    }

    pub(crate) fn observed(notify: impl Fn(&Operation) + Send + Sync + 'static) -> Self {
        Self::with_sink(Sink::Native(Box::new(notify)))
    }

    fn with_sink(sink: Sink) -> Self {
        Self {
            inner: Arc::new(Inner {
                operations: RwLock::new(Vec::new()),
                decisions: Mutex::new(HashMap::new()),
                pausing: Mutex::new(()),
                unpaused: Condvar::new(),
                sink,
                awake: Awake::new(),
                last_emit: Mutex::new(Instant::now()),
                next_id: AtomicU64::new(1),
                cancelled_before_start: AtomicBool::new(false),
            }),
        }
    }

    pub fn start(
        &self,
        op_type: OperationType,
        phase: OperationPhase,
        total_items: usize,
    ) -> String {
        let id = format!("op-{}", self.inner.next_id.fetch_add(1, Ordering::Relaxed));
        let now = now_timestamp();
        {
            let mut operations = self.inner.operations.write();
            operations.retain(|operation| {
                operation
                    .completed_at
                    .is_none_or(|completed| now - completed < FINISHED_RETENTION_MS)
            });
            let cancelled = self
                .inner
                .cancelled_before_start
                .swap(false, Ordering::Relaxed);
            operations.push(Operation {
                id: id.clone(),
                op_type,
                status: if cancelled {
                    OperationStatus::Cancelled
                } else {
                    OperationStatus::InProgress
                },
                phase,
                destination_label: None,
                destination_is_removable: false,
                progress: 0.0,
                current_file: None,
                bytes_processed: 0,
                total_bytes: 0,
                items_processed: 0,
                total_items: total_items.max(1),
                conflict: None,
                error: None,
                full: None,
                created: Vec::new(),
                left_out: 0,
                stoppable: !cancelled,
                started_at: now,
                completed_at: None,
            });
            self.inner.awake.keep(true);
        }
        self.emit();
        id
    }

    pub fn is_busy(&self) -> bool {
        self.inner
            .operations
            .read()
            .iter()
            .any(|operation| !operation.is_finished())
    }

    pub fn operations(&self) -> Vec<Operation> {
        self.inner.operations.read().iter().rev().cloned().collect()
    }

    fn status(&self, id: &str) -> Option<OperationStatus> {
        self.inner
            .operations
            .read()
            .iter()
            .find(|operation| operation.id == id)
            .map(|operation| operation.status)
    }

    /// Waits while the operation is paused, and fails once it's cancelled.
    pub fn guard(&self, id: &str) -> Result<(), String> {
        match self.status_once_unpaused(id) {
            Some(OperationStatus::Cancelled) => Err(t!(L10N, "rover-operations-cancelled")),
            _ => Ok(()),
        }
    }

    /// The last [`OperationsQueue::guard`] of an operation whose remaining
    /// step can't be paused or cancelled.
    pub fn commit(&self, id: &str) -> Result<(), String> {
        loop {
            let mut operations = self.inner.operations.write();
            let op = operations
                .iter_mut()
                .find(|op| op.id == id)
                .ok_or_else(|| t!(L10N, "rover-operations-finished"))?;
            match op.status {
                OperationStatus::Cancelled => return Err(t!(L10N, "rover-operations-cancelled")),
                OperationStatus::Paused => {
                    drop(operations);
                    self.guard(id)?;
                }
                _ => {
                    op.stoppable = false;
                    drop(operations);
                    self.emit();
                    return Ok(());
                }
            }
        }
    }

    fn status_once_unpaused(&self, id: &str) -> Option<OperationStatus> {
        let status = self.status(id);
        if status != Some(OperationStatus::Paused) {
            return status;
        }
        let mut pausing = self.inner.pausing.lock();
        loop {
            let status = self.status(id);
            if status != Some(OperationStatus::Paused) {
                return status;
            }
            self.inner.unpaused.wait(&mut pausing);
        }
    }

    pub fn update_progress(
        &self,
        id: &str,
        current_file: Option<String>,
        bytes_processed: u64,
        items_processed: usize,
    ) {
        self.update(id, false, |operation| {
            if current_file.is_some() {
                operation.current_file = current_file;
            }
            operation.bytes_processed = bytes_processed.min(operation.total_bytes);
            operation.items_processed = items_processed.min(operation.total_items);
            operation.progress = if operation.total_bytes > 0 {
                operation.bytes_processed as f32 / operation.total_bytes as f32
            } else {
                operation.items_processed as f32 / operation.total_items as f32
            };
        });
    }

    pub fn set_phase(&self, id: &str, phase: OperationPhase) {
        self.update(id, true, |operation| {
            operation.phase = phase;
            operation.stoppable = phase != OperationPhase::Finalizing
                && operation.status != OperationStatus::Cancelled;
        });
    }

    pub fn set_full(&self, id: &str, folder: String) {
        self.update(id, true, |operation| operation.full = Some(folder));
    }

    pub fn set_destination(&self, id: &str, label: Option<String>, removable: bool) {
        self.update(id, true, |operation| {
            operation.destination_label = label;
            operation.destination_is_removable = removable;
        });
    }

    pub fn set_totals(&self, id: &str, total_bytes: u64, total_items: usize) {
        self.update(id, true, |operation| {
            operation.total_bytes = total_bytes;
            operation.total_items = total_items.max(1);
            operation.progress = 0.0;
        });
    }

    pub fn set_created(&self, id: &str, created: Vec<String>) {
        self.update(id, false, |operation| operation.created = created);
    }

    /// Counts an item that only means something where it is, like the socket
    /// of a running app, and that the destination can't hold.
    pub fn leave_out(&self, id: &str) {
        self.update(id, false, |operation| operation.left_out += 1);
    }

    pub fn ask(&self, id: &str, conflict: Conflict) -> Result<Decision, String> {
        let (sender, receiver) = mpsc::channel();
        self.inner.decisions.lock().insert(id.to_string(), sender);
        self.update(id, true, |operation| operation.conflict = Some(conflict));
        let decision = match self.status(id) {
            Some(OperationStatus::Cancelled) => Err(RecvError),
            _ => receiver.recv(),
        }
        .map_err(|_| t!(L10N, "rover-operations-cancelled"));
        self.inner.decisions.lock().remove(id);
        self.update(id, true, |operation| operation.conflict = None);
        decision
    }

    pub fn decide(&self, id: &str, decision: Decision) -> Result<(), String> {
        self.inner
            .decisions
            .lock()
            .get(id)
            .ok_or_else(|| t!(L10N, "rover-operations-answered"))?
            .send(decision)
            .map_err(|_| t!(L10N, "rover-operations-finished"))
    }

    /// Closes the operation and answers what went wrong, which being cancelled
    /// isn't.
    pub fn finish(&self, id: &str, result: Result<(), String>) -> Result<(), String> {
        let completed_at = Some(now_timestamp());
        let cancelled = self.status(id) == Some(OperationStatus::Cancelled);
        match &result {
            Ok(()) => self.update(id, true, |operation| {
                operation.status = OperationStatus::Completed;
                operation.phase = if operation.destination_is_removable {
                    OperationPhase::SafeToEject
                } else {
                    OperationPhase::Completed
                };
                operation.progress = 1.0;
                operation.bytes_processed = operation.total_bytes;
                operation.items_processed = operation.total_items;
                operation.current_file = None;
                operation.stoppable = false;
                operation.completed_at = completed_at;
            }),
            Err(error) => self.update(id, true, |operation| {
                if !cancelled {
                    operation.status = OperationStatus::Failed;
                    operation.error = Some(error.clone());
                }
                operation.current_file = None;
                operation.stoppable = false;
                operation.completed_at = completed_at;
            }),
        }
        let operations = self.inner.operations.read();
        self.inner
            .awake
            .keep(operations.iter().any(|operation| !operation.is_finished()));
        drop(operations);
        if cancelled { Ok(()) } else { result }
    }

    pub(crate) fn cancel_current(&self) {
        let id = {
            let operations = self.inner.operations.read();
            let Some(operation) = operations.last() else {
                self.inner
                    .cancelled_before_start
                    .store(true, Ordering::Relaxed);
                return;
            };
            operation.id.clone()
        };
        self.cancel(&id);
    }

    pub fn cancel(&self, id: &str) {
        self.update(id, true, |operation| {
            if operation.stoppable {
                operation.status = OperationStatus::Cancelled;
                operation.stoppable = false;
            }
        });
        self.inner.decisions.lock().remove(id);
        self.wake_paused();
    }

    pub fn pause(&self, id: &str) {
        self.update(id, true, |operation| {
            if operation.stoppable && operation.status == OperationStatus::InProgress {
                operation.status = OperationStatus::Paused;
            }
        });
    }

    pub fn resume(&self, id: &str) {
        self.update(id, true, |operation| {
            if operation.status == OperationStatus::Paused {
                operation.status = OperationStatus::InProgress;
            }
        });
        self.wake_paused();
    }

    fn wake_paused(&self) {
        drop(self.inner.pausing.lock());
        self.inner.unpaused.notify_all();
    }

    pub(crate) fn update(&self, id: &str, significant: bool, updater: impl FnOnce(&mut Operation)) {
        {
            let mut operations = self.inner.operations.write();
            let Some(operation) = operations.iter_mut().find(|operation| operation.id == id) else {
                return;
            };
            updater(operation);
        }
        if significant || self.inner.last_emit.lock().elapsed() >= PROGRESS_EMIT_INTERVAL {
            self.emit();
        }
    }

    fn emit(&self) {
        *self.inner.last_emit.lock() = Instant::now();
        match &self.inner.sink {
            Sink::Window(events) => {
                events.emit(OPERATIONS_CHANGED, self.operations());
            }
            Sink::Native(notify) => {
                if let Some(op) = self.inner.operations.read().last() {
                    notify(op)
                }
            }
        }
    }
}

fn now_timestamp() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| duration.as_millis() as i64)
}
