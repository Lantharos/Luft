use std::collections::BTreeSet;
use std::fs::{self, File};
use std::path::{Path, PathBuf};

use luft_files::data;
use luft_i18n::t;

use super::resolve::Resolver;
use super::seen::Seen;
use super::space::{file_name, path_items, path_size};
use crate::files::operations::{OperationPhase, OperationsQueue, Resolution};
use crate::files::privileged::{self, Pair, arrived, remove_paths};
use crate::files::text::name_of;
use crate::files::trash;
use crate::history::Step;
use crate::l10n::L10N;
use crate::locations::drives;

#[derive(Clone, Copy, PartialEq)]
pub(super) enum Mode {
    Copy,
    Move,
}

struct Copied {
    original: PathBuf,
    copy: PathBuf,
    seen: Seen,
}

pub(super) struct Tracker<'a> {
    pub queue: &'a OperationsQueue,
    pub id: &'a str,
    pub mode: Mode,
    pub total_bytes: u64,
    pub steps: Vec<Step>,
    /// What the item being copied held so far.
    pub seen: Seen,
    bytes_processed: u64,
    items_processed: usize,
    resolver: Resolver,
    denied: Vec<Pair>,
    copied: Vec<Copied>,
    emptied: Vec<PathBuf>,
}

impl<'a> Tracker<'a> {
    pub fn new(queue: &'a OperationsQueue, id: &'a str, mode: Mode, resolver: Resolver) -> Self {
        Self {
            queue,
            id,
            mode,
            total_bytes: 0,
            steps: Vec::new(),
            seen: Seen::default(),
            bytes_processed: 0,
            items_processed: 0,
            resolver,
            denied: Vec::new(),
            copied: Vec::new(),
            emptied: Vec::new(),
        }
    }

    pub fn prepare(&mut self, plan: &[(PathBuf, PathBuf)]) -> Result<(), String> {
        if let Some((_, destination)) = plan.first() {
            let drive = drives::drive_for_path(destination);
            let label = drive
                .as_ref()
                .map(|drive| drive.name.clone())
                .or_else(|| file_name(destination));
            self.queue.set_destination(
                self.id,
                label,
                drive.is_some_and(|drive| drive.is_removable),
            );
        }
        let mut total_items = 0;
        for (source, _) in plan {
            for entry in walkdir::WalkDir::new(source).into_iter().flatten() {
                self.guard()?;
                total_items += 1;
                if let Ok(metadata) = entry.metadata()
                    && metadata.is_file()
                {
                    self.total_bytes += metadata.len();
                }
            }
        }
        self.queue
            .set_totals(self.id, self.total_bytes, total_items);
        Ok(())
    }

    pub fn resolve(&mut self, source: &Path, target: &Path) -> Result<Resolution, String> {
        self.resolver.resolve(self.queue, self.id, source, target)
    }

    pub fn guard(&self) -> Result<(), String> {
        self.queue.guard(self.id)
    }

    pub fn set_file(&self, path: &Path) {
        self.queue.update_progress(
            self.id,
            Some(path.to_string_lossy().into_owned()),
            self.bytes_processed,
            self.items_processed,
        );
    }

    pub fn add_bytes(&mut self, bytes: u64, path: &Path) {
        self.bytes_processed = self.bytes_processed.saturating_add(bytes);
        self.set_file(path);
    }

    pub fn add_item(&mut self, path: &Path) -> Result<(), String> {
        self.guard()?;
        self.items_processed += 1;
        self.set_file(path);
        Ok(())
    }

    pub fn mark_done(&mut self, path: &Path) -> Result<(), String> {
        self.guard()?;
        self.bytes_processed = self.bytes_processed.saturating_add(path_size(path));
        self.items_processed += path_items(path);
        self.set_file(path);
        Ok(())
    }

    pub fn trash_existing(&mut self, target: &Path) -> Result<(), String> {
        let trashed = trash::put(target)?;
        self.steps.push(Step::Trashed(trashed));
        Ok(())
    }

    /// Records a finished copy. When it's half of a move, the original stays
    /// until [`Tracker::let_go`].
    pub fn placed(&mut self, source: &Path, target: &Path) {
        let (from, to) = (source.to_path_buf(), target.to_path_buf());
        self.steps.push(match self.mode {
            Mode::Copy => Step::Created(to),
            Mode::Move => {
                self.copied.push(Copied {
                    original: from.clone(),
                    copy: to.clone(),
                    seen: self.seen,
                });
                Step::Moved { from, to }
            }
        });
    }

    /// Leaves an item this account may not place for [`Tracker::settle`],
    /// which asks an administrator about all of them at once.
    pub fn defer(&mut self, source: &Path, target: PathBuf) -> Result<(), String> {
        self.mark_done(source)?;
        self.denied.push((source.to_path_buf(), target));
        Ok(())
    }

    pub fn claims(&self, target: &Path) -> bool {
        self.denied.iter().any(|(_, claimed)| claimed == target)
    }

    /// Notes a folder whose contents were moved into another one, for
    /// [`Tracker::let_go`] to remove once nothing of it is left.
    pub fn leave(&mut self, folder: &Path) {
        self.emptied.push(folder.to_path_buf());
    }

    pub fn settle(&mut self) -> Result<(), String> {
        let denied = std::mem::take(&mut self.denied);
        let settled = match self.mode {
            Mode::Copy => privileged::copy(&denied),
            Mode::Move => privileged::move_to(&denied),
        };
        for (source, target) in denied {
            match self.mode {
                Mode::Copy if target.symlink_metadata().is_ok() => {
                    self.steps.push(Step::Created(target));
                }
                Mode::Move if arrived(&source, &target) => self.steps.push(Step::Moved {
                    from: source,
                    to: target,
                }),
                _ => {}
            }
        }
        settled
    }

    /// Waits until everything copied here has reached the drive.
    pub fn finalize(&mut self) -> Result<(), String> {
        self.guard()?;
        self.queue.set_phase(self.id, OperationPhase::Finalizing);
        let created = self.steps.iter().filter_map(|step| match step {
            Step::Created(path) => Some(path.as_path()),
            _ => None,
        });
        flush(created)
    }

    /// Removes the originals of what was copied to another drive, once the
    /// copies have reached it. When they can't, the copies go instead. An
    /// original that holds more than its copy stays.
    pub fn let_go(&mut self) -> Result<(), String> {
        let copied = std::mem::take(&mut self.copied);
        let gone = if copied.is_empty() {
            Ok(())
        } else {
            self.queue.set_phase(self.id, OperationPhase::Finalizing);
            match flush(copied.iter().map(|item| item.copy.as_path())) {
                Ok(()) => remove_originals(copied),
                Err(error) => {
                    let _ = remove_paths(copied.into_iter().map(|item| item.copy));
                    Err(error)
                }
            }
        };
        if gone.is_err() {
            self.steps.retain(|step| match step {
                Step::Moved { from, .. } => from.symlink_metadata().is_err(),
                _ => true,
            });
        }
        for folder in self.emptied.drain(..) {
            let _ = fs::remove_dir(folder);
        }
        gone
    }

    pub fn roll_back(&mut self) {
        let mut created = Vec::new();
        let mut trashed = Vec::new();
        for step in self.steps.drain(..).rev() {
            match step {
                Step::Created(path) => created.push(path),
                Step::Trashed(item) => trashed.push(item),
                Step::Moved { .. } => {}
            }
        }
        let _ = remove_paths(created);
        for item in trashed {
            let _ = trash::restore_item(&item);
        }
    }
}

fn remove_originals(copied: Vec<Copied>) -> Result<(), String> {
    let (whole, partial): (Vec<_>, Vec<_>) = copied
        .into_iter()
        .partition(|item| item.seen.is_all_of(&item.original));
    let removed = remove_paths(whole.into_iter().map(|item| item.original));
    let kept = partial.first().map_or(Ok(()), |item| {
        Err(t!(
            L10N,
            "rover-operations-original-kept",
            name = name_of(&item.original)
        ))
    });
    removed.and(kept)
}

fn flush<'a>(items: impl Iterator<Item = &'a Path>) -> Result<(), String> {
    let folders: BTreeSet<&Path> = items.filter_map(Path::parent).collect();
    data::flush(folders.into_iter().map(File::open)).map_err(|error| error.to_string())
}
