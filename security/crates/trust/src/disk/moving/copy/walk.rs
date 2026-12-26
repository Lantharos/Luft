use std::collections::HashMap;
use std::collections::hash_map::Entry;
use std::fs::{File, Metadata};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::mpsc::SyncSender;

use anyhow::{Context, Result, anyhow, ensure};

use super::batch::{Batch, Engine, Folder, Job, Link, Target};
use super::file::{self, Flags};
use super::transfer::Completed;
use super::{BLOCK, ENTRY};

/// The folder a new entry goes to.
struct Parent {
    to: PathBuf,
    device: u64,
    inherited: Flags,
    fresh: bool,
    subvolume: bool,
}

pub(super) struct Walk<'a> {
    from: &'a Path,
    to: &'a Path,
    engine: &'a Engine<'a>,
    limit: u64,
    completed: Completed,
    batches: SyncSender<Batch>,
    batch: Batch,
    linked: HashMap<(u64, u64), (PathBuf, u64)>,
    read_only: Vec<PathBuf>,
}

impl<'a> Walk<'a> {
    pub fn new(
        from: &'a Path,
        to: &'a Path,
        engine: &'a Engine<'a>,
        limit: u64,
        completed: Completed,
        batches: SyncSender<Batch>,
    ) -> Self {
        Self {
            from,
            to,
            engine,
            limit,
            completed,
            batches,
            batch: Batch::default(),
            linked: HashMap::new(),
            read_only: Vec::new(),
        }
    }

    /// Goes through everything, and returns the subvolumes to make read-only at the end.
    pub fn run(mut self) -> Result<Vec<PathBuf>> {
        let meta = self.from.symlink_metadata()?;
        let fresh = self.to.read_dir()?.next().is_none();
        self.folder(self.from.to_owned(), self.to.to_owned(), meta, fresh, false)?;
        ensure!(self.completed.is_empty(), "Missing transferred file");
        self.send()?;
        Ok(self.read_only)
    }

    fn send(&mut self) -> Result<()> {
        self.batches
            .send(std::mem::take(&mut self.batch))
            .map_err(|_| anyhow!("The copy stopped"))
    }

    fn queued(&mut self) -> Result<()> {
        if self.batch.full(self.limit) {
            self.send()?;
        }
        Ok(())
    }

    fn folder(
        &mut self,
        from: PathBuf,
        to: PathBuf,
        meta: Metadata,
        fresh: bool,
        subvolume: bool,
    ) -> Result<()> {
        let from = self.engine.deep.reach(from)?;
        let to = self.engine.deep.reach(to)?;
        let flags = Flags::of(&File::open(&from)?)?;
        if !fresh {
            file::reopen_dir(&to)?;
        }
        flags.begin_dir(&to)?;
        let parent = Parent {
            to,
            device: meta.dev(),
            inherited: flags.inherited(),
            fresh,
            subvolume,
        };
        for child in file::children(&from)? {
            self.entry(child, &parent)?;
        }
        if flags.late() {
            self.engine.flag_later(&parent.to, flags);
        }
        self.batch.folders.push(Folder {
            from,
            to: parent.to,
            meta,
        });
        self.queued()
    }

    fn entry(&mut self, from: PathBuf, parent: &Parent) -> Result<()> {
        let meta = from.symlink_metadata()?;
        let to = parent.to.join(from.file_name().context("Missing name")?);
        let target = if parent.fresh {
            Target::Absent
        } else {
            file::state(&meta, &to)?
        };
        if meta.is_dir() {
            let subvolume = file::is_subvolume(&meta, parent.device);
            if target == Target::Absent {
                file::make_dir(&to, subvolume)?;
            }
            if subvolume && file::read_only(&from) {
                self.read_only.push(to.clone());
            }
            let fresh = target == Target::Absent;
            return self.folder(from, to, meta, fresh, subvolume || parent.subvolume);
        }
        if let Some(receipt) = self.completed.remove(&*self.engine.deep.real(&from)) {
            receipt.resume(&from, &meta, &to)?;
            self.engine.clones.learn(&to, &receipt.shared);
            let flags = Flags::of(&File::open(&from)?)?;
            if flags.late() {
                self.engine.flag_later(&to, flags);
            }
            self.engine.progress.add(ENTRY + receipt.allocated);
            return Ok(());
        }
        if meta.nlink() > 1 {
            match self.linked.entry((meta.dev(), meta.ino())) {
                Entry::Vacant(first) => {
                    first.insert((to.clone(), meta.nlink() - 1));
                }
                Entry::Occupied(mut first) => {
                    let (path, left) = first.get_mut();
                    *left -= 1;
                    let first = if *left == 0 {
                        first.remove().0
                    } else {
                        path.clone()
                    };
                    let replace = target != Target::Absent;
                    self.batch.links.push(Link { first, to, replace });
                    return self.queued();
                }
            }
        }
        if meta.is_file() {
            self.batch.bytes += meta.blocks() * BLOCK;
        }
        self.batch.jobs.push(Job {
            from,
            to,
            meta,
            target,
            inherited: parent.inherited,
            subvolume: parent.subvolume,
        });
        self.queued()
    }
}
