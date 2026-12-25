mod copy;
mod moving;
mod resolve;
mod seen;
mod space;
#[cfg(test)]
mod tests;
mod tracker;

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::thread;

use luft_i18n::t;

use super::identity::{self, Identity};
use super::operations::{OperationPhase, OperationType, OperationsQueue, Resolution};
use crate::files::text::{first_name, name_of};
use crate::history::{History, Step};
use crate::l10n::L10N;
use resolve::Resolver;
pub(crate) use resolve::{available_destination, available_name};
pub(crate) use space::path_size;
use tracker::{Mode, Tracker};

type Plan = Vec<(PathBuf, PathBuf)>;

struct Labels {
    done: String,
    undone: String,
}

pub fn copy_items(
    sources: Vec<String>,
    destination: String,
    queue: &OperationsQueue,
    history: &History,
) -> Result<String, String> {
    let destination = PathBuf::from(destination);
    let labels = Labels {
        done: t!(
            L10N,
            "rover-history-copied",
            count = sources.len(),
            name = first_name(&sources),
            folder = name_of(&destination)
        ),
        undone: copies_removed(&sources),
    };
    let plan = sources
        .into_iter()
        .map(|source| (PathBuf::from(source), destination.clone()))
        .collect();
    start(
        Mode::Copy,
        plan,
        Resolver::default(),
        labels,
        queue,
        history,
    )
}

pub fn move_items(
    sources: Vec<String>,
    destination: String,
    queue: &OperationsQueue,
    history: &History,
) -> Result<String, String> {
    let destination = PathBuf::from(destination);
    let here = identity::of_folder(&destination);
    let sources: Vec<String> = sources
        .into_iter()
        .filter(|source| identity::of_folder(copy::parent(Path::new(source))) != here)
        .collect();
    if sources.is_empty() {
        return Err(t!(L10N, "rover-operations-already-here"));
    }
    let labels = Labels {
        done: t!(
            L10N,
            "rover-history-moved",
            count = sources.len(),
            name = first_name(&sources),
            folder = name_of(&destination)
        ),
        undone: t!(
            L10N,
            "rover-history-moved-back",
            count = sources.len(),
            name = first_name(&sources)
        ),
    };
    let plan = sources
        .into_iter()
        .map(|source| (PathBuf::from(source), destination.clone()))
        .collect();
    start(
        Mode::Move,
        plan,
        Resolver::default(),
        labels,
        queue,
        history,
    )
}

pub fn duplicate_items(
    paths: Vec<String>,
    queue: &OperationsQueue,
    history: &History,
) -> Result<String, String> {
    let labels = Labels {
        done: t!(
            L10N,
            "rover-history-duplicated",
            count = paths.len(),
            name = first_name(&paths)
        ),
        undone: copies_removed(&paths),
    };
    let plan = paths
        .into_iter()
        .map(PathBuf::from)
        .map(|path| {
            let parent = copy::parent(&path).to_path_buf();
            (path, parent)
        })
        .collect();
    let resolver = Resolver::forced(Resolution::KeepBoth);
    start(Mode::Copy, plan, resolver, labels, queue, history)
}

/// Items an undo brings back from another drive, all at once so the drive is
/// waited for once.
pub(crate) struct Relocation<'a>(Tracker<'a>);

impl<'a> Relocation<'a> {
    pub fn new(queue: &'a OperationsQueue, id: &'a str) -> Self {
        Self(Tracker::new(queue, id, Mode::Move, Resolver::default()))
    }

    pub fn add(&mut self, from: &Path, to: &Path) -> Result<(), String> {
        self.0
            .prepare(&[(from.to_path_buf(), copy::parent(to).to_path_buf())])?;
        copy::copy_to(from, to.to_path_buf(), true, &mut self.0)
    }

    /// Completes the moves added since the last time, putting each on `done`.
    pub fn finish(&mut self, done: &mut Vec<Step>) -> Result<(), String> {
        let settled = self.0.guard().and_then(|()| self.0.settle());
        let gone = self.0.let_go();
        if !self.0.steps.is_empty() {
            done.append(&mut self.0.steps);
            self.0.queue.set_phase(self.0.id, OperationPhase::Moving);
        }
        gone.and(settled)
    }
}

fn start(
    mode: Mode,
    plan: Plan,
    resolver: Resolver,
    labels: Labels,
    queue: &OperationsQueue,
    history: &History,
) -> Result<String, String> {
    let mut around: Option<(&Path, HashSet<Identity>)> = None;
    for (source, destination) in &plan {
        let folders = match &mut around {
            Some((folder, folders)) if folder == destination => folders,
            _ if !destination.is_dir() => {
                return Err(t!(L10N, "rover-operations-not-folder"));
            }
            other => &mut other.insert((destination, identity::around(destination))).1,
        };
        if identity::of_item(source).is_some_and(|source| folders.contains(&source)) {
            return Err(t!(L10N, "rover-operations-inside-itself"));
        }
    }
    let op_type = match mode {
        Mode::Copy => OperationType::Copy,
        Mode::Move => OperationType::Move,
    };
    let id = queue.start(op_type, OperationPhase::Preparing, plan.len());
    let queue = queue.clone();
    let history = history.clone();
    let operation_id = id.clone();
    thread::spawn(move || {
        let mut tracker = Tracker::new(&queue, &operation_id, mode, resolver);
        let result = tracker.prepare(&plan).and_then(|()| match mode {
            Mode::Copy => copy_all(&plan, &mut tracker),
            Mode::Move => move_all(&plan, &mut tracker),
        });
        if mode == Mode::Copy && result.is_err() {
            tracker.roll_back();
        }
        let notify = mode == Mode::Move
            || tracker
                .steps
                .iter()
                .any(|step| matches!(step, Step::Trashed(_)));
        if mode == Mode::Move && result.is_ok() {
            queue.set_created(&operation_id, moving::arrivals(&plan, &tracker.steps));
        }
        history.record(labels.done, labels.undone, tracker.steps, notify);
        let _ = queue.finish(&operation_id, result);
    });
    Ok(id)
}

fn make_sure_it_fits(destination: &Path, tracker: &Tracker) -> Result<(), String> {
    space::ensure_space(destination, tracker.total_bytes).inspect_err(|_| {
        tracker
            .queue
            .set_full(tracker.id, space::drive_folder(destination));
    })
}

fn copy_all(plan: &Plan, tracker: &mut Tracker) -> Result<(), String> {
    if let Some((_, destination)) = plan.first() {
        make_sure_it_fits(destination, tracker)?;
    }
    tracker.queue.set_phase(tracker.id, OperationPhase::Copying);
    for (source, destination) in plan {
        copy::copy_to(source, target(source, destination)?, true, tracker)?;
    }
    tracker.settle()?;
    tracker.finalize()
}

fn move_all(plan: &Plan, tracker: &mut Tracker) -> Result<(), String> {
    if space::crosses_device(plan)
        && let Some((_, destination)) = plan.first()
    {
        make_sure_it_fits(destination, tracker)?;
    }
    tracker.queue.set_phase(tracker.id, OperationPhase::Moving);
    let moved = plan
        .iter()
        .try_for_each(|(source, destination)| {
            moving::move_to(source, target(source, destination)?, tracker)
        })
        .and_then(|()| tracker.settle());
    tracker.let_go().and(moved)
}

fn target(source: &Path, destination: &Path) -> Result<PathBuf, String> {
    source
        .file_name()
        .map(|name| destination.join(name))
        .ok_or_else(|| t!(L10N, "rover-files-invalid-source"))
}

fn copies_removed(paths: &[String]) -> String {
    t!(
        L10N,
        "rover-history-copies-removed",
        count = paths.len(),
        name = first_name(paths)
    )
}
