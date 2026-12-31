use std::collections::HashSet;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use gio::prelude::*;
use gio::{File, glib};

use super::super::inspect;
use super::{Failure, Job, Result, item, local, parent, publish, removal, renamed};

const STALE: &str = "rover-history-changed";

struct Stamp {
    path: PathBuf,
    id: (u64, u64),
    modified: Option<SystemTime>,
}
impl Stamp {
    fn read(path: PathBuf) -> Result<Self> {
        let info = fs::symlink_metadata(&path)?;
        Ok(Self {
            path,
            id: (info.dev(), info.ino()),
            modified: info.modified().ok(),
        })
    }
    fn check(&self) -> Result<()> {
        let Ok(info) = fs::symlink_metadata(&self.path) else {
            return Err(Failure::Message(STALE));
        };
        if self.id != (info.dev(), info.ino()) {
            return Err(Failure::Message(STALE));
        }
        if self.modified != info.modified().ok()
            && !(info.is_dir()
                && fs::read_dir(&self.path).is_ok_and(|mut entries| entries.next().is_none()))
        {
            return Err(Failure::Message(STALE));
        }
        Ok(())
    }
}

enum Step {
    Rename(Vec<(Stamp, PathBuf)>),
    Trash(Stamp),
    Restore(Stamp, rover_lib::Trashed),
    Mode(File, String, u32),
}

fn move_set(changes: &[(Stamp, PathBuf)], job: &mut Job) -> Result<()> {
    let mut sources = HashSet::new();
    let mut targets = HashSet::new();
    for (origin, target) in changes {
        job.check()?;
        origin.check()?;
        if !sources.insert(&origin.path) || !targets.insert(target) {
            return Err(Failure::Message("rover-rename-problem-repeated"));
        }
    }
    for target in targets {
        if !sources.contains(target) && fs::symlink_metadata(target).is_ok() {
            return Err(Failure::Message("rover-rename-problem-taken"));
        }
    }
    let mut journal: Vec<(PathBuf, PathBuf)> = Vec::new();
    let mut rename = |from: &Path, to: &Path| -> Result<()> {
        job.check()?;
        job.progress(&File::for_path(from), 0, 0);
        publish(from, &File::for_path(to))?;
        journal.push((from.to_owned(), to.to_owned()));
        Ok(())
    };
    let result = (|| -> Result<()> {
        let mut parked = Vec::new();
        for (source, target) in changes {
            if sources.contains(target) {
                let temp = source
                    .path
                    .with_file_name(format!(".rover-rename-{}", glib::uuid_string_random()));
                rename(&source.path, &temp)?;
                parked.push((temp, target));
            } else {
                rename(&source.path, target)?;
            }
        }
        for (temp, target) in parked {
            rename(&temp, target)?;
        }
        Ok(())
    })();
    if result.is_err() {
        let mut incomplete = false;
        for (source, dest) in journal.into_iter().rev() {
            if publish(&dest, &File::for_path(source)).is_err() {
                incomplete = true;
            }
        }
        if incomplete {
            return Err(Failure::Message("rover-history-incomplete"));
        }
    }
    result
}

impl Step {
    fn apply(&self, job: &mut Job) -> Result<Step> {
        job.check()?;
        match self {
            Self::Rename(changes) => {
                move_set(changes, job)?;
                let inverse = changes
                    .iter()
                    .map(|(source, dest)| {
                        (
                            Stamp {
                                path: dest.clone(),
                                id: source.id,
                                modified: source.modified,
                            },
                            source.path.clone(),
                        )
                    })
                    .collect();
                Ok(Self::Rename(inverse))
            }
            Self::Trash(origin) => {
                origin.check()?;
                let file = File::for_path(&origin.path);
                job.progress(&file, 0, 0);
                let target = removal::put(&file, &job.cancel)?.ok_or(Failure::Message(STALE))?;
                Ok(Self::Restore(Stamp::read(target.file.clone())?, target))
            }
            Self::Restore(stamp, trashed) => {
                stamp.check()?;
                job.progress(&File::for_path(&trashed.file), 0, 0);
                let restored = rover_lib::restore_item(trashed).map_err(Failure::Transfer)?;
                Ok(Self::Trash(Stamp::read(restored)?))
            }
            Self::Mode(file, identity, mode) => {
                let (id, previous) = inspect::permissions(file, identity, *mode)?;
                Ok(Self::Mode(file.clone(), id, previous))
            }
        }
    }
}

#[derive(Default)]
pub(super) struct Record(
    Vec<Step>,
    Option<(rover_lib::transfers::Change, Vec<Stamp>)>,
);
impl Record {
    pub(super) fn is_empty(&self) -> bool {
        self.0.is_empty() && self.1.is_none()
    }

    pub(super) fn transferred(&mut self, change: rover_lib::transfers::Change) {
        if !change.is_empty()
            && let Ok(stamps) = change
                .paths()
                .map(|p| Stamp::read(p.to_owned()))
                .collect::<Result<Vec<_>>>()
        {
            self.1 = Some((change, stamps));
        }
    }
    pub(super) fn created(&mut self, file: &File) {
        if let Some(path) = file.path()
            && let Ok(stamp) = Stamp::read(path)
            && glib::user_data_dir()
                .ancestors()
                .find_map(|parent| fs::metadata(parent).ok())
                .is_some_and(|data| data.dev() == stamp.id.0)
        {
            self.0.push(Step::Trash(stamp));
        }
    }
    pub(super) fn moved(&mut self, file: &File, from: &File) {
        if let Some(path) = file.path()
            && let Some(old) = from.path()
            && let Ok(stamp) = Stamp::read(path)
            && old
                .parent()
                .and_then(|p| fs::metadata(p).ok())
                .is_some_and(|dir| dir.dev() == stamp.id.0)
        {
            self.0.push(Step::Rename(vec![(stamp, old)]));
        }
    }
    pub(super) fn trashed(&mut self, item: Option<rover_lib::Trashed>) {
        if let Some(item) = item
            && let Ok(stamp) = Stamp::read(item.file.clone())
        {
            self.0.push(Step::Restore(stamp, item));
        }
    }
    pub(super) fn mode(&mut self, file: File, identity: String, mode: u32) {
        self.0.push(Step::Mode(file, identity, mode));
    }
}

pub(super) fn rename(
    job: &mut Job,
    folder: &File,
    entries: Vec<(String, String)>,
) -> Result<Vec<String>> {
    let mut changes = Vec::new();
    let mut selected = Vec::new();
    for (uri, name) in entries {
        let source = item(folder, &uri)?;
        let target = renamed(&parent(&source)?, &source, &name)?;
        if !target.equal(&source) {
            changes.push((Stamp::read(local(&source)?)?, local(&target)?));
        }
        selected.push(target.uri().into());
    }
    if !changes.is_empty() {
        let inverse = Step::Rename(changes).apply(job)?;
        job.record.0.push(inverse);
    }
    Ok(selected)
}

#[derive(Clone, Copy)]
pub(super) enum Way {
    Undo,
    Redo,
}

/// What can be undone and redone. One of these runs at a time, beside any other work.
#[derive(Default)]
pub(super) struct History {
    undo: Vec<Record>,
    redo: Vec<Record>,
    replaying: bool,
}

impl History {
    pub(super) fn add(&mut self, record: Record) {
        self.undo.push(record);
        if self.undo.len() > 100 {
            self.undo.remove(0);
        }
    }

    pub(super) fn forget_undone(&mut self) {
        self.redo.clear();
    }

    pub(super) fn begin(&mut self, way: Way) -> Option<Record> {
        if self.replaying {
            return None;
        }
        let record = match way {
            Way::Undo => self.undo.pop(),
            Way::Redo => self.redo.pop(),
        }?;
        self.replaying = true;
        Some(record)
    }

    /// Takes back what is left of a record that was replayed, and what brings back the rest.
    pub(super) fn replayed(&mut self, way: Way, left: Record, reversed: Record) {
        self.replaying = false;
        let (from, to) = match way {
            Way::Undo => (&mut self.undo, &mut self.redo),
            Way::Redo => (&mut self.redo, &mut self.undo),
        };
        from.extend(Some(left).filter(|record| !record.is_empty()));
        to.extend(Some(reversed).filter(|record| !record.is_empty()));
    }

    pub(super) fn state(&self) -> (bool, bool) {
        (
            !self.replaying && !self.undo.is_empty(),
            !self.replaying && !self.redo.is_empty(),
        )
    }
}

/// Takes the steps of a record back one by one, and answers what is left of it, what brings the
/// rest back and how it went.
pub(super) fn replay(job: &mut Job, mut record: Record) -> (Record, Record, Result<()>) {
    let mut reversed = Record::default();
    let mut result = Ok(());
    if let Some((mut change, stamps)) = record.1.take() {
        if let Err(error) = stamps
            .iter()
            .try_for_each(Stamp::check)
            .and_then(|()| job.check())
        {
            return (record, reversed, Err(error));
        }
        let (inverse, status) = change.reverse(&job.engine.as_ref().unwrap().control());
        record.transferred(change);
        reversed.transferred(inverse);
        result = status.map_err(Failure::Transfer);
    }
    while let Some(step) = record.0.pop() {
        match step.apply(job) {
            Ok(inverse) => reversed.0.push(inverse),
            Err(error) => {
                if !matches!(error, Failure::Message(STALE)) {
                    record.0.push(step);
                }
                result = Err(error);
                break;
            }
        }
    }
    (record, reversed, result)
}
