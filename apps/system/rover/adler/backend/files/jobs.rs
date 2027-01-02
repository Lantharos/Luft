use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Instant;

use adler::{App, Channel, State, Topic, Type, command};
use gio::prelude::*;
use gio::{Cancellable, File};
use rover_lib::transfers::{
    Control, Operation, OperationPhase, OperationStatus, OperationType, Resolution, Transfer,
};
use serde::Serialize;

use super::history::{History, Record, Way, replay};
use super::{Command, Failure, Job, Result, check_folder};
use crate::apps::rover::backend::folder::Folders;

/// What can be undone and done again.
pub static HISTORY: Topic<Reversible> = Topic::new("history").from_setup();

#[derive(Serialize, Type)]
pub struct Reversible {
    pub undo: bool,
    pub redo: bool,
}

/// How far something is.
#[derive(Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum News {
    /// For work on many files.
    Transfer { transfer: Box<Operation> },
    /// For work that only has a file it is at.
    Step {
        name: Option<String>,
        fraction: Option<f64>,
    },
}

/// How work on many files ended.
#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Finished {
    status: OperationStatus,
    phase: OperationPhase,
    op_type: OperationType,
    destination_label: Option<String>,
    /// In milliseconds.
    duration: i64,
    left_out: usize,
    total_items: usize,
    /// The folder that had no more room.
    full: Option<String>,
}

impl Finished {
    fn new(operation: &Operation, end: i64) -> Self {
        Self {
            status: operation.status,
            phase: operation.phase,
            op_type: operation.op_type,
            destination_label: operation.destination_label.clone(),
            duration: end - operation.started_at,
            left_out: operation.left_out,
            total_items: operation.total_items,
            full: operation
                .full
                .as_ref()
                .map(|path| File::for_path(path).uri().into()),
        }
    }
}

/// What became of something that was to be done.
#[derive(Default, Serialize, Type)]
pub struct Done {
    /// The files that came out of it.
    made: Vec<String>,
    /// Whether it can be undone, or done again when it was undone.
    reversible: bool,
    /// Whether nothing was done because there is no trash.
    trashless: bool,
    error: Option<String>,
    finished: Option<Finished>,
}

struct Running {
    cancel: Cancellable,
    engine: Option<Control>,
}

/// What is being done to files, and what can be undone. Several things can go on at once.
#[derive(Default)]
pub struct Jobs {
    running: RefCell<HashMap<u32, Running>>,
    history: RefCell<History>,
}

/// How a job ended, away from the app's own thread.
enum Outcome {
    Did(Record, Result<Vec<String>>),
    Replayed(Way, Record, Record, Result<()>),
}

fn perform(
    mut job: Job,
    folder: &File,
    command: Command,
    replayed: Option<(Way, Record)>,
) -> Outcome {
    if let Some((way, record)) = replayed {
        let (left, reversed, result) = replay(&mut job, record);
        return Outcome::Replayed(way, left, reversed, result);
    }
    let result = check_folder(folder).and_then(|()| job.run(folder, command));
    if let Some(activity) = job.activity.take() {
        activity.finish(
            result
                .as_ref()
                .map(|_| ())
                .map_err(|failure| failure.message().unwrap_or_default()),
        );
    }
    Outcome::Did(job.record, result)
}

impl Jobs {
    pub fn announce(&self, app: &App) {
        app.send(&HISTORY, &self.history.borrow().state());
    }

    /// Keeps what can be undone and answers what was made, and whether it can be undone.
    fn settle(&self, outcome: Outcome) -> (Result<Vec<String>>, bool) {
        let mut history = self.history.borrow_mut();
        match outcome {
            Outcome::Did(record, result) => {
                let reversible = !record.is_empty();
                if result.is_ok() || reversible {
                    history.forget_undone();
                }
                if reversible {
                    history.add(record);
                }
                (result, reversible)
            }
            Outcome::Replayed(way, left, reversed, result) => {
                let reversible = !reversed.is_empty();
                history.replayed(way, left, reversed);
                (result.map(|()| Vec::new()), reversible)
            }
        }
    }

    fn with_engine(&self, id: u32, act: impl FnOnce(&Control)) {
        if let Some(engine) = self
            .running
            .borrow()
            .get(&id)
            .and_then(|job| job.engine.as_ref())
        {
            act(engine);
        }
    }
}

/// Does something with files in the open folder. The interface picks the number it is known by while
/// it goes on.
#[command]
pub async fn operate(
    app: App,
    jobs: State<Jobs>,
    folders: State<Folders>,
    id: u32,
    wanted: Command,
    told: Channel<News>,
) -> Done {
    let way = match wanted {
        Command::Undo => Some(Way::Undo),
        Command::Redo => Some(Way::Redo),
        _ => None,
    };
    let mut replayed = None;
    if let Some(way) = way {
        let Some(record) = jobs.history.borrow_mut().begin(way) else {
            return Done::default();
        };
        replayed = Some((way, record));
        jobs.announce(&app);
    }
    let finished = Arc::new(Mutex::new(None));
    let engine = wanted.transfers().then(|| {
        let (told, finished) = (told.clone(), finished.clone());
        Transfer::new(move |operation| match operation.completed_at {
            Some(end) => {
                finished
                    .lock()
                    .unwrap()
                    .replace(Finished::new(operation, end));
            }
            None => told.send(News::Transfer {
                transfer: Box::new(operation.clone()),
            }),
        })
    });
    let cancel = Cancellable::new();
    jobs.running.borrow_mut().insert(
        id,
        Running {
            cancel: cancel.clone(),
            engine: engine.as_ref().map(Transfer::control),
        },
    );
    let job = Job {
        record: Record::default(),
        cancel: cancel.clone(),
        told,
        update: Instant::now(),
        engine,
        activity: None,
        index: 0,
        grouped: false,
    };
    let folder = folders.current();
    let outcome = adler::blocking(move || perform(job, &folder, wanted, replayed)).await;
    jobs.running.borrow_mut().remove(&id);
    let (result, reversible) = jobs.settle(outcome);
    jobs.announce(&app);
    let done = Done {
        reversible,
        finished: finished.lock().unwrap().take(),
        ..Done::default()
    };
    match result {
        Ok(made) => Done { made, ..done },
        Err(_) if cancel.is_cancelled() => done,
        Err(failure) => Done {
            trashless: matches!(failure, Failure::Trashless),
            error: failure.message(),
            ..done
        },
    }
}

#[command]
pub fn cancel_job(jobs: State<Jobs>, id: u32) {
    jobs.with_engine(id, Control::cancel);
    if let Some(job) = jobs.running.borrow().get(&id) {
        job.cancel.cancel();
    }
}

#[command]
pub fn pause_job(jobs: State<Jobs>, id: u32, paused: bool) {
    jobs.with_engine(id, |engine| engine.paused(paused));
}

/// Says what to do about a file that is there already, and about all the others if wanted.
#[command]
pub fn resolve_conflict(jobs: State<Jobs>, id: u32, resolution: Resolution, all: bool) {
    jobs.with_engine(id, |engine| engine.decide(resolution, all));
}
