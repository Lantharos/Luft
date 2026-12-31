mod locations;
mod put;

use std::ffi::OsStr;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use luft_i18n::t;

use super::operations::{OperationPhase, OperationType, OperationsQueue};
use super::privileged::{self, remove_or_defer};
use crate::history::{Step, Steps};
use crate::l10n::L10N;
use crate::locations::cloud::is_cloud;
pub use locations::TrashLocation;
use locations::parse_trashinfo;
pub(crate) use locations::trash_locations;
pub use put::{
    Trashed, put, put_denied, put_or_defer, restore as restore_item, restore_denied,
    restore_or_defer,
};

pub fn move_to_trash(
    paths: Vec<String>,
    queue: &OperationsQueue,
    record: &Steps,
) -> Result<(), String> {
    let mut steps = Vec::new();
    let mut denied = Vec::new();
    let (id, placed) = run_batch(
        queue,
        OperationType::Trash,
        OperationPhase::Moving,
        paths,
        |path, _| {
            if is_cloud(&path) {
                return Err(t!(L10N, "rover-trash-cloud"));
            }
            let trashed = put_or_defer(Path::new(&path), &mut denied)?;
            steps.extend(trashed.map(Step::Trashed));
            Ok(())
        },
    );
    let result = placed.and_then(|()| {
        steps.extend(put_denied(&denied)?.into_iter().map(Step::Trashed));
        Ok(())
    });
    record.keep(steps);
    queue.finish(&id, result)
}

pub fn restore(ids: Vec<String>, queue: &OperationsQueue, record: &Steps) -> Result<(), String> {
    let mut steps = Vec::new();
    let mut denied = Vec::new();
    let locations = trash_locations()?;
    let (id, moved) = run_batch(
        queue,
        OperationType::Move,
        OperationPhase::Moving,
        ids,
        |item, _| {
            let item = Located::find(&item, &locations)?.trashed()?;
            if restore_or_defer(&item, &mut denied)? {
                steps.push(Step::Created(item.original));
            }
            Ok(())
        },
    );
    let result = moved.and_then(|()| {
        let (restored, result) = restore_denied(denied);
        steps.extend(restored.into_iter().map(Step::Created));
        result
    });
    record.keep(steps);
    queue.finish(&id, result)
}

pub fn delete_items(paths: Vec<String>, queue: &OperationsQueue) -> Result<(), String> {
    let mut denied = Vec::new();
    let (id, removed) = run_batch(
        queue,
        OperationType::Delete,
        OperationPhase::Deleting,
        paths,
        |path, id| {
            let proceed = || queue.guard(id).map_err(io::Error::other);
            remove_or_defer(PathBuf::from(path), &mut denied, proceed).map(drop)
        },
    );
    queue.finish(&id, removed.and_then(|()| privileged::delete(&denied)))
}

pub fn delete_permanently(ids: Vec<String>, queue: &OperationsQueue) -> Result<(), String> {
    let locations = trash_locations()?;
    let items = ids
        .iter()
        .map(|id| Located::find(id, &locations))
        .collect::<Result<_, _>>()?;
    remove_for_good(items, queue)
}

/// Deletes what it can of the items, asks an administrator once about the
/// rest, and answers the first thing that went wrong.
fn remove_for_good(items: Vec<Located>, queue: &OperationsQueue) -> Result<(), String> {
    let id = queue.start(OperationType::Delete, OperationPhase::Deleting, items.len());
    let mut denied = Vec::new();
    let mut notes = Vec::new();
    let mut failed = Ok(());
    for (index, item) in items.into_iter().enumerate() {
        if queue.guard(&id).is_err() {
            break;
        }
        queue.update_progress(
            &id,
            Some(item.file.to_string_lossy().into_owned()),
            0,
            index,
        );
        let proceed = || queue.guard(&id).map_err(io::Error::other);
        match remove_or_defer(item.file, &mut denied, proceed) {
            Ok(true) => {
                let _ = fs::remove_file(item.info);
            }
            Ok(false) => notes.push(item.info),
            Err(error) => failed = failed.and(Err(error)),
        }
    }
    let result = queue.commit(&id).and_then(|()| {
        privileged::delete(&denied)?;
        for note in notes {
            let _ = fs::remove_file(note);
        }
        failed
    });
    queue.finish(&id, result)
}

/// Runs `action` on every item, showing how far it got, and answers the
/// operation to finish once what's left of the work is done, which can't be
/// stopped.
fn run_batch(
    queue: &OperationsQueue,
    op_type: OperationType,
    phase: OperationPhase,
    items: Vec<String>,
    mut action: impl FnMut(String, &str) -> Result<(), String>,
) -> (String, Result<(), String>) {
    let id = queue.start(op_type, phase, items.len());
    let result = items.into_iter().enumerate().try_for_each(|(index, item)| {
        queue.guard(&id)?;
        queue.update_progress(&id, Some(item.clone()), 0, index);
        action(item, &id)
    });
    let committed = result.and_then(|()| queue.commit(&id));
    (id, committed)
}

struct Located {
    trash: PathBuf,
    file: PathBuf,
    info: PathBuf,
}

impl Located {
    fn find(id: &str, locations: &[TrashLocation]) -> Result<Self, String> {
        let file = PathBuf::from(id);
        let invalid = || t!(L10N, "rover-trash-invalid-item", item = id);
        let name = file.file_name().ok_or_else(invalid)?;
        let files_dir = file.parent().ok_or_else(invalid)?;
        if files_dir.file_name().is_none_or(|dir| dir != "files") {
            return Err(invalid());
        }
        let trash = files_dir.parent().ok_or_else(invalid)?;
        if !locations
            .iter()
            .any(|location| Path::new(&location.path) == trash)
        {
            return Err(t!(L10N, "rover-trash-outside", item = id));
        }
        Ok(Self::named(trash.to_path_buf(), name))
    }

    fn named(trash: PathBuf, name: &OsStr) -> Self {
        let mut info_name = name.to_os_string();
        info_name.push(".trashinfo");
        Self {
            file: trash.join("files").join(name),
            info: trash.join("info").join(info_name),
            trash,
        }
    }

    fn trashed(self) -> Result<Trashed, String> {
        let original = parse_trashinfo(&self.info, &self.trash)
            .map(|(path, _)| PathBuf::from(path))
            .ok_or_else(|| {
                t!(
                    L10N,
                    "rover-trash-origin-unknown",
                    path = self.file.display().to_string()
                )
            })?;
        Ok(Trashed {
            original,
            file: self.file,
            info: self.info,
        })
    }
}
