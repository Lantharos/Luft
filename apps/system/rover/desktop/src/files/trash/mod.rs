mod locations;
mod put;

use std::ffi::{OsStr, OsString};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use luft_i18n::t;
use serde::Serialize;

use super::operations::{OperationPhase, OperationType, OperationsQueue};
use super::privileged::{self, remove_or_defer};
use crate::files::text::first_name;
use crate::history::{History, Step};
use crate::l10n::L10N;
use crate::locations::cloud::is_cloud;
pub use locations::TrashLocation;
use locations::parse_trashinfo;
pub(crate) use locations::trash_locations;
pub use put::{
    Trashed, put, put_denied, put_or_defer, restore as restore_item, restore_denied,
    restore_or_defer,
};
use specta::Type;

#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TrashItem {
    pub id: String,
    pub name: String,
    pub original_path: String,
    pub trash_path: String,
    pub deleted_at: i64,
    pub size: u64,
    pub is_dir: bool,
}

#[derive(Debug, Serialize, Type)]
pub struct TrashContents {
    pub items: Vec<TrashItem>,
    pub locations: Vec<TrashLocation>,
}

pub fn list_trash() -> Result<TrashContents, String> {
    let mut items = Vec::new();
    let mut locations = Vec::new();
    for location in trash_locations()? {
        let trash = Path::new(&location.path);
        let Ok(entries) = fs::read_dir(trash.join("files")) else {
            continue;
        };
        let count = items.len();
        items.extend(
            entries
                .flatten()
                .map(|entry| trash_item(trash, &location.path, &entry)),
        );
        if items.len() > count {
            locations.push(location);
        }
    }
    items.sort_by_key(|item| std::cmp::Reverse(item.deleted_at));
    Ok(TrashContents { items, locations })
}

pub fn move_to_trash(
    paths: Vec<String>,
    queue: &OperationsQueue,
    history: &History,
) -> Result<(), String> {
    let label = t!(
        L10N,
        "rover-history-trashed",
        count = paths.len(),
        name = first_name(&paths)
    );
    let undo_label = t!(
        L10N,
        "rover-history-put-back",
        count = paths.len(),
        name = first_name(&paths)
    );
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
    history.record(label, undo_label, steps, true);
    queue.finish(&id, result)
}

pub fn restore(ids: Vec<String>, queue: &OperationsQueue, history: &History) -> Result<(), String> {
    let label = t!(L10N, "rover-history-restored", count = ids.len());
    let undo_label = t!(L10N, "rover-history-trashed-again", count = ids.len());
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
    history.record(label, undo_label, steps, false);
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
    let items = ids
        .iter()
        .map(|id| Located::find(id, &locations))
        .collect::<Result<_, _>>()?;
    remove_for_good(items, queue)
}

pub fn empty_trash(trash_path: Option<String>, queue: &OperationsQueue) -> Result<(), String> {
    let locations = trash_locations()?;
    let emptied: Vec<PathBuf> = match trash_path {
        Some(path) if locations.iter().any(|location| location.path == path) => vec![path.into()],
        Some(path) => return Err(t!(L10N, "rover-trash-unknown-location", path = path)),
        None => locations
            .into_iter()
            .map(|location| location.path.into())
            .collect(),
    };
    let items: Vec<Located> = emptied
        .iter()
        .flat_map(|trash| {
            names_in(trash.join("files")).map(|name| Located::named(trash.clone(), &name))
        })
        .collect();
    if !items.is_empty() {
        remove_for_good(items, queue)?;
    }
    emptied.iter().for_each(|trash| forget_strays(trash));
    Ok(())
}

/// Deletes what it can of the items, asks an administrator once about the
/// rest, and answers the first thing that went wrong.
fn remove_for_good(items: Vec<Located>, queue: &OperationsQueue) -> Result<(), String> {
    let id = queue.start(OperationType::Delete, OperationPhase::Deleting, items.len());
    let locations = trash_locations()?;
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

/// Removes the notes about items that left the trash without them.
fn forget_strays(trash: &Path) {
    let info = trash.join("info");
    for name in names_in(info.clone()) {
        let gone = Path::new(&name).file_stem().is_some_and(|item| {
            let file = trash.join("files").join(item);
            file.symlink_metadata()
                .is_err_and(|error| error.kind() == io::ErrorKind::NotFound)
        });
        if gone {
            let _ = fs::remove_file(info.join(name));
        }
    }
}

fn names_in(folder: PathBuf) -> impl Iterator<Item = OsString> {
    fs::read_dir(folder)
        .into_iter()
        .flat_map(|entries| entries.flatten().map(|entry| entry.file_name()))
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
        Ok(Self::named(trash.to_path_buf(), name))
    }

    fn named(trash: PathBuf, name: &OsStr) -> Self {
        }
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

fn trash_item(trash: &Path, trash_path: &str, entry: &fs::DirEntry) -> TrashItem {
    let name = entry.file_name().to_string_lossy().into_owned();
    let path = entry.path();
    let metadata = entry.metadata().ok();
    let is_dir = metadata.as_ref().is_some_and(fs::Metadata::is_dir);
    let size = if is_dir {
        dir_size(&path)
    } else {
        metadata.map_or(0, |metadata| metadata.len())
    };
    let info = trash.join("info").join(format!("{name}.trashinfo"));
    let (original_path, deleted_at) =
        parse_trashinfo(&info, trash).unwrap_or_else(|| (path.to_string_lossy().into_owned(), 0));

    TrashItem {
        id: path.to_string_lossy().into_owned(),
        name,
        original_path,
        trash_path: trash_path.to_string(),
        deleted_at,
        size,
        is_dir,
    }
}

fn dir_size(path: &Path) -> u64 {
    walkdir::WalkDir::new(path)
        .into_iter()
        .flatten()
        .filter_map(|entry| entry.metadata().ok())
        .filter(walkdir::Metadata::is_file)
        .map(|metadata| metadata.len())
        .sum()
}
