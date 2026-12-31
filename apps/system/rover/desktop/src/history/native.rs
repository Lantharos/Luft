use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver};

use super::{History, Step, revert};
use crate::files::operations::{Decision, OperationPhase, OperationsQueue};
use crate::files::{transfer, trash};
use crate::l10n::L10N;
use luft_i18n::t;

pub use crate::files::operations::{Conflict, ConflictItem, Operation, OperationType, Resolution};

#[derive(Clone)]
pub struct Control(OperationsQueue);

pub struct Transfer {
    control: Control,
    finished: Receiver<()>,
}

#[derive(Default)]
pub struct Change(Vec<Step>);

impl Change {
    pub fn paths(&self) -> impl Iterator<Item = &Path> {
        self.0.iter().map(|step| match step {
            Step::Created(path) | Step::Moved { to: path, .. } => path.as_path(),
            Step::Trashed(trash) => trash.file.as_path(),
        })
    }

    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    pub fn reverse(&mut self, control: &Control) -> (Self, Result<(), String>) {
        let queue = &control.0;
        let id = queue.start(OperationType::Move, OperationPhase::Moving, self.0.len());
        let result = revert::revert(std::mem::take(&mut self.0), queue, &id);
        self.0 = result.left;
        let status = queue.finish(&id, result.error.map_or(Ok(()), Err));
        (Self(result.steps), status)
    }
}

impl Control {
    pub fn cancel(&self) {
        self.0.cancel_current();
    }
    pub fn paused(&self, pause: bool) {
        if let Some(op) = self.0.operations().first() {
            if pause {
                self.0.pause(&op.id)
            } else {
                self.0.resume(&op.id)
            }
        }
    }
    pub fn decide(&self, resolution: Resolution, apply_to_all: bool) {
        if let Some(op) = self.0.operations().first() {
            let _ = self.0.decide(
                &op.id,
                Decision {
                    resolution,
                    apply_to_all,
                },
            );
        }
    }
}

impl Change {
    /// Runs something that records what it did, and keeps that, even when it failed partway.
    fn record(
        &mut self,
        control: &Control,
        work: impl FnOnce(&OperationsQueue, &History) -> Result<(), String>,
    ) -> Result<(), String> {
        let history = History::new(Default::default(), control.0.clone());
        let result = work(&control.0, &history);
        if let Some(record) = history.inner.stacks.lock().undo.pop() {
            self.0 = record.steps;
        }
        result
    }

    fn created(&self) -> impl Iterator<Item = &PathBuf> {
        self.0.iter().filter_map(|step| match step {
            Step::Created(path) => Some(path),
            _ => None,
        })
    }
}

impl Transfer {
    pub fn trash(&self, paths: Vec<String>, change: &mut Change) -> Result<(), String> {
        change.record(&self.control, |queue, history| {
            trash::move_to_trash(paths, queue, history)
        })
    }

    /// Puts items back where they were, and answers where that is.
    pub fn restore(&self, items: Vec<String>, change: &mut Change) -> Result<Vec<PathBuf>, String> {
        change.record(&self.control, |queue, history| {
            trash::restore(items, queue, history)
        })?;
        Ok(change.created().cloned().collect())
    }

    /// Deletes items that are in a trash.
    pub fn empty(&self, items: Vec<String>) -> Result<(), String> {
        trash::delete_permanently(items, &self.control.0)
    }

    /// Deletes files where they are, without a trash.
    pub fn delete(&self, paths: Vec<String>) -> Result<(), String> {
        trash::delete_items(paths, &self.control.0)
    }

    pub fn new(notify: impl Fn(&Operation) + Send + Sync + 'static) -> Self {
        let (sender, finished) = mpsc::channel();
        let queue = OperationsQueue::observed(move |op| {
            notify(op);
            if op.completed_at.is_some() {
                let _ = sender.send(());
            }
        });
        Self {
            control: Control(queue),
            finished,
        }
    }
    pub fn control(&self) -> Control {
        self.control.clone()
    }

    pub fn begin(&self, kind: OperationType, count: usize) -> Activity {
        let queue = self.control.0.clone();
        let phase = match kind {
            OperationType::Compress => OperationPhase::Compressing,
            OperationType::Extract => OperationPhase::Extracting,
            OperationType::Move => OperationPhase::Moving,
            OperationType::Copy => OperationPhase::Copying,
            _ => OperationPhase::Preparing,
        };
        let id = queue.start(kind, phase, count);
        Activity { queue, id }
    }

    pub fn run(
        &self,
        sources: Vec<String>,
        destination: String,
        moving: bool,
        change: &mut Change,
    ) -> Result<Vec<PathBuf>, String> {
        let target = PathBuf::from(&destination);
        change.record(&self.control, |queue, history| {
            if moving {
                transfer::move_items(sources, destination, queue, history)?;
            } else {
                transfer::copy_items(sources, destination, queue, history)?;
            }
            self.finished
                .recv()
                .map_err(|_| t!(L10N, "rover-operations-cancelled"))
        })?;
        let operation = self
            .control
            .0
            .operations()
            .into_iter()
            .next()
            .expect("a transfer completed");
        if let Some(error) = operation.error {
            return Err(error);
        }
        if moving {
            Ok(operation.created.into_iter().map(PathBuf::from).collect())
        } else {
            Ok(change
                .created()
                .filter(|path| path.parent() == Some(&target))
                .cloned()
                .collect())
        }
    }
}

#[derive(Clone)]
pub struct Activity {
    queue: OperationsQueue,
    id: String,
}

impl Activity {
    pub fn check(&self) -> Result<(), String> {
        self.queue.guard(&self.id)
    }
    pub fn commit(&self) -> Result<(), String> {
        self.queue.commit(&self.id)
    }
    pub fn ask(&self, conflict: Conflict) -> Result<(Resolution, bool), String> {
        let answer = self.queue.ask(&self.id, conflict)?;
        Ok((answer.resolution, answer.apply_to_all))
    }
    pub fn progress(&self, file: String, done: u64, total: u64, index: usize) {
        self.queue.update(&self.id, false, |op| {
            op.current_file = Some(file);
            op.bytes_processed = done;
            op.total_bytes = total;
            op.items_processed = index;
            let part = if total > 0 {
                (done as f32 / total as f32).min(1.)
            } else {
                0.
            };
            op.progress = op
                .progress
                .max((index as f32 + part) / op.total_items as f32);
        });
    }
    pub fn finish(self, result: Result<(), String>) {
        let _ = self.queue.finish(&self.id, result);
    }
}
