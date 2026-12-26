use std::fs::{File, Metadata};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::mpsc::{Receiver, Sender, SyncSender};

use anyhow::{Context, Result};
use luft_extents::Reader;
use rustix::fs::syncfs;

use super::clones::{Clones, Piece, Placed};
use super::deep::Deep;
use super::file::{self, Attributes, Flags};
use super::transfer::{Copy, Transfer};
use super::{ENTRY, Progress, parallel, verity};

const BUFFER: usize = 1 << 20;
const ENTRIES: usize = 32768;

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Target {
    Absent,
    Unfinished,
    Finished,
}

pub(super) struct Job {
    pub from: PathBuf,
    pub to: PathBuf,
    pub meta: Metadata,
    pub target: Target,
    pub inherited: Flags,
    pub subvolume: bool,
}

pub(super) struct Link {
    pub first: PathBuf,
    pub to: PathBuf,
    pub replace: bool,
}

pub(super) struct Folder {
    pub from: PathBuf,
    pub to: PathBuf,
    pub meta: Metadata,
}

/// Copies that become safe together: one flush for all of them, and their times after it.
#[derive(Default)]
pub(super) struct Batch {
    pub jobs: Vec<Job>,
    pub links: Vec<Link>,
    pub folders: Vec<Folder>,
    pub bytes: u64,
}

impl Batch {
    pub fn full(&self, limit: u64) -> bool {
        self.bytes >= limit || self.jobs.len() + self.links.len() + self.folders.len() >= ENTRIES
    }
}

/// What's left to do for a file once the data of its batch is on the disk.
struct Rest {
    clones: Vec<Piece>,
    flags: Flags,
    released: Option<Vec<Placed>>,
}

pub(super) struct Filled {
    batch: Batch,
    rest: Vec<(usize, Rest)>,
}

struct Worker {
    reader: Reader,
    attributes: Attributes,
    buffer: Vec<u8>,
}

impl Default for Worker {
    fn default() -> Self {
        Self {
            reader: Reader::default(),
            attributes: Attributes::default(),
            buffer: vec![0; BUFFER],
        }
    }
}

pub(super) struct Engine<'a> {
    pub clones: Clones,
    pub progress: &'a Progress,
    pub releasing: bool,
    pub late: Mutex<Vec<(PathBuf, Flags)>>,
    pub deep: Deep,
}

impl Engine<'_> {
    pub fn flag_later(&self, to: &Path, flags: Flags) {
        self.late
            .lock()
            .expect("late attributes")
            .push((to.to_owned(), flags));
    }

    fn fill_file(&self, worker: &mut Worker, job: &Job) -> Result<Option<Rest>> {
        let Job { from, to, meta, .. } = job;
        let source = File::open(from)?;
        let size = meta.len();
        let flags = Flags::of(&source)?;
        let inode = worker.reader.inode(&source, meta.ino())?;
        let shared = self
            .clones
            .shared_in(&inode.extents, size, flags.nocow(), job.subvolume);
        let released = self.releasing && !job.subvolume && inode.releasable();
        if flags.late() {
            self.flag_later(to, flags);
        }
        self.progress
            .add(inode.extents.iter().map(|extent| extent.length).sum());
        if job.target == Target::Finished && !released {
            self.clones.learn(to, &shared);
            return Ok(None);
        }
        let target = file::create(to, job.target != Target::Absent)?;
        flags
            .begin(&target, job.inherited)
            .context("Its attributes couldn't be kept")?;
        let pieces = self.clones.pieces(to, &inode.extents, size, &shared);
        file::copy_pieces(&source, &target, &pieces, &mut worker.buffer)?;
        let cloned = pieces.iter().any(|piece| piece.cloned.is_some());
        if !cloned {
            if pieces.last().map_or(0, |last| last.at + last.length) < size {
                target.set_len(size)?;
            }
            drop(target);
            complete(&source, to, flags)?;
            worker.attributes.keep(from, to, meta)?;
        }
        Ok((cloned || released).then_some(Rest {
            clones: if cloned { pieces } else { Vec::new() },
            flags,
            released: released.then_some(shared),
        }))
    }

    fn fill_entry(&self, worker: &mut Worker, job: &Job) -> Result<Option<Rest>> {
        self.progress.add(ENTRY);
        if job.meta.is_file() {
            return self.fill_file(worker, job);
        }
        if job.target != Target::Finished {
            let replace = job.target != Target::Absent;
            file::make_other(&job.from, &job.to, &job.meta, replace)?;
            worker.attributes.keep(&job.from, &job.to, &job.meta)?;
            file::keep_times(&job.to, &job.meta)?;
        }
        Ok(None)
    }

    /// Writes the data of each batch. Batches bigger than `room` are only in progress alone.
    pub fn fill(
        &self,
        batches: Receiver<Batch>,
        filled: SyncSender<Filled>,
        settled: Receiver<u64>,
        room: u64,
    ) -> Result<()> {
        let mut unsettled = 0;
        for batch in batches {
            while unsettled > 0 && unsettled + batch.bytes > room {
                unsettled -= settled.recv()?;
            }
            unsettled += batch.bytes;
            let rest = parallel::each(&batch.jobs, Worker::default, |worker, job| {
                self.fill_entry(worker, job)
                    .with_context(|| format!("Copying {}", job.from.display()))
            })?;
            filled.send(Filled { batch, rest })?;
        }
        Ok(())
    }

    fn settle_batch(&self, target: &File, batch: &Batch, rest: &[(usize, Rest)]) -> Result<()> {
        syncfs(target)?;
        parallel::each(rest, Attributes::default, |attributes, (index, rest)| {
            let Job { from, to, meta, .. } = &batch.jobs[*index];
            if !rest.clones.is_empty() {
                file::clone_pieces(to, &rest.clones, meta.len())?;
                complete(&File::open(from)?, to, rest.flags)?;
                attributes.keep(from, to, meta)?;
            }
            file::keep_times(to, meta).map(|()| None::<()>)
        })?;
        parallel::each(
            &batch.jobs,
            || (),
            |(), job| {
                if job.meta.is_file() && job.target != Target::Finished {
                    file::keep_times(&job.to, &job.meta)?;
                }
                Ok(None::<()>)
            },
        )?;
        parallel::each(
            &batch.links,
            || (),
            |(), link| file::hard_link(&link.first, &link.to, link.replace).map(|()| None::<()>),
        )?;
        parallel::each(&batch.folders, Attributes::default, |attributes, folder| {
            attributes.keep(&folder.from, &folder.to, &folder.meta)?;
            file::keep_times(&folder.to, &folder.meta).map(|()| None::<()>)
        })?;
        self.progress
            .add((batch.links.len() + batch.folders.len()) as u64 * ENTRY);
        Ok(())
    }

    pub fn settle(
        &self,
        root: &Path,
        target: &File,
        mut transfer: Option<Transfer>,
        filled: Receiver<Filled>,
        settled: Sender<u64>,
    ) -> Result<()> {
        for Filled { batch, rest } in filled {
            self.settle_batch(target, &batch, &rest)?;
            if let Some(transfer) = &mut transfer {
                let copies: Vec<_> = rest
                    .into_iter()
                    .filter_map(|(index, rest)| {
                        let Job { from, to, meta, .. } = &batch.jobs[index];
                        let shared = rest.released?;
                        Some(Copy {
                            from,
                            to,
                            meta,
                            shared,
                        })
                    })
                    .collect();
                transfer.release(root, &self.deep, &copies)?;
            }
            let _ = settled.send(batch.bytes);
        }
        Ok(())
    }
}

fn complete(source: &File, to: &Path, flags: Flags) -> Result<()> {
    if flags.verity() {
        verity::enable(to, &verity::read(source)?)?;
    }
    Ok(())
}
