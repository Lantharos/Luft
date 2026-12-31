use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;
use std::time::Instant;

use gio::prelude::*;
use gio::{Cancellable, File, glib};
use rover_lib::transfers::{Control, Resolution, Transfer};
use serde_json::json;

use super::history::{History, Record, Way, replay};
use super::{Command, Failure, Job, Result, archive, check_folder};
use crate::Sender;

struct Running {
    cancel: Cancellable,
    engine: Option<Control>,
}

#[derive(Default)]
struct Jobs {
    running: HashMap<u32, Running>,
    history: History,
}

/// How a job ended, away from the main thread.
enum Outcome {
    Did(Record, Result<Vec<String>>),
    Replayed(Way, Record, Record, Result<()>),
}

/// The part that reports how far it is, for work that takes a while.
fn engine(id: u32, command: &Command, out: &Sender) -> Option<Transfer> {
    if matches!(
        command,
        Command::Folder { .. }
            | Command::File { .. }
            | Command::Rename { .. }
            | Command::RenameMany { .. }
            | Command::Permissions { .. }
    ) {
        return None;
    }
    let out = out.clone();
    Some(Transfer::new(move |op| {
        let Some(end) = op.completed_at else {
            return out.send("operation.transfer", &(id, op));
        };
        let finished = json!({
            "status": op.status, "phase": op.phase, "opType": op.op_type,
            "destinationLabel": op.destination_label, "duration": end - op.started_at,
            "leftOut": op.left_out, "totalItems": op.total_items,
            "full": op.full.as_ref().map(|path| File::for_path(path).uri().to_string()),
        });
        out.send("operation.finished", &(id, finished));
    }))
}

fn perform(mut job: Job, folder: &File, command: Command, record: Option<Record>) -> Outcome {
    if let Some(record) = record {
        let way = if matches!(command, Command::Undo) {
            Way::Undo
        } else {
            Way::Redo
        };
        let (left, reversed, result) = replay(&mut job, record);
        return Outcome::Replayed(way, left, reversed, result);
    }
    let result = check_folder(folder).and_then(|()| job.run(folder, command));
    if let Some(activity) = job.activity.take() {
        let status = result.as_ref().map(|_| ()).map_err(|error| match error {
            Failure::Trashless => String::new(),
            Failure::Io(error) => error.message().to_string(),
            Failure::Message(id) => id.to_string(),
            Failure::Transfer(error) => error.clone(),
        });
        activity.finish(status);
    }
    Outcome::Did(job.record, result)
}

impl Jobs {
    /// Keeps what can be undone and answers what was made, and whether it can be undone.
    fn settle(&mut self, outcome: Outcome) -> (Result<Vec<String>>, bool) {
        match outcome {
            Outcome::Did(record, result) => {
                let reversible = !record.is_empty();
                if result.is_ok() || reversible {
                    self.history.forget_undone();
                }
                if reversible {
                    self.history.add(record);
                }
                (result, reversible)
            }
            Outcome::Replayed(way, left, reversed, result) => {
                let reversible = !reversed.is_empty();
                self.history.replayed(way, left, reversed);
                (result.map(|()| Vec::new()), reversible)
            }
        }
    }

    fn control(&self, topic: &str, json: &str) -> bool {
        let engine = |id| self.running.get(&id).and_then(|job| job.engine.as_ref());
        match topic {
            "operation.cancel" => {
                if let Some(job) = serde_json::from_str(json)
                    .ok()
                    .and_then(|id: u32| self.running.get(&id))
                {
                    if let Some(engine) = &job.engine {
                        engine.cancel();
                    }
                    job.cancel.cancel();
                }
            }
            "operation.pause" => {
                if let Ok((id, paused)) = serde_json::from_str(json)
                    && let Some(engine) = engine(id)
                {
                    engine.paused(paused);
                }
            }
            "operation.resolve" => {
                if let Ok((id, resolution, all)) = serde_json::from_str::<(_, Resolution, _)>(json)
                    && let Some(engine) = engine(id)
                {
                    engine.decide(resolution, all);
                }
            }
            _ => return false,
        }
        true
    }
}

fn begin(jobs: &Rc<RefCell<Jobs>>, out: &Sender, folder: &File, id: u32, command: Command) {
    let cancel = Cancellable::new();
    let way = match command {
        Command::Undo => Some(Way::Undo),
        Command::Redo => Some(Way::Redo),
        _ => None,
    };
    let record = way.and_then(|way| jobs.borrow_mut().history.begin(way));
    if way.is_some() && record.is_none() {
        return out.send("operation.done", &(id, json!([]), None::<()>, false));
    }
    if record.is_some() {
        out.send("operation.history", &jobs.borrow().history.state());
    }
    let engine = engine(id, &command, out);
    jobs.borrow_mut().running.insert(
        id,
        Running {
            cancel: cancel.clone(),
            engine: engine.as_ref().map(Transfer::control),
        },
    );
    let extracting = matches!(&command, Command::Extract { .. });
    let job = Job {
        id,
        record: Record::default(),
        cancel: cancel.clone(),
        out: out.clone(),
        update: Instant::now(),
        engine,
        activity: None,
        index: 0,
        grouped: false,
    };
    let (jobs, out, folder) = (jobs.clone(), out.clone(), folder.clone());
    glib::MainContext::ref_thread_default().spawn_local(async move {
        let outcome = gio::spawn_blocking(move || perform(job, &folder, command, record))
            .await
            .expect("file operation worker");
        let (result, reversible) = {
            let mut jobs = jobs.borrow_mut();
            jobs.running.remove(&id);
            let settled = jobs.settle(outcome);
            out.send("operation.history", &jobs.history.state());
            settled
        };
        let (made, error) = match result {
            Ok(made) => (made, None),
            Err(_) if cancel.is_cancelled() => (Vec::new(), None),
            Err(Failure::Trashless) => (Vec::new(), Some("trashless".to_owned())),
            Err(Failure::Transfer(error)) => (Vec::new(), Some(error)),
            Err(Failure::Message(id)) => (Vec::new(), Some(id.to_owned())),
            Err(Failure::Io(error)) => (Vec::new(), Some(error.message().to_owned())),
        };
        out.send("operation.done", &(id, &made, &error, reversible));
        if extracting && error.is_none() && !made.is_empty() {
            archive::offer_apps(out, made);
        }
    });
}

/// Runs what people do to their files. Several of these can go on at once.
pub(in crate::apps::rover::backend) fn worker(
    out: Sender,
) -> impl FnMut(&str, &str, &File) -> bool {
    let jobs = Rc::new(RefCell::new(Jobs::default()));
    move |topic, json, folder| {
        if topic != "operation" {
            return jobs.borrow().control(topic, json);
        }
        match serde_json::from_str::<(u32, Command)>(json) {
            Ok((id, command)) => begin(&jobs, &out, folder, id, command),
            Err(error) => eprintln!("rover: an operation made no sense: {error}"),
        }
        true
    }
}
