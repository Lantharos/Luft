mod batch;
mod clones;
mod compare;
mod deep;
mod file;
mod parallel;
pub mod removal;
pub mod transfer;
pub mod verify;
mod verity;
mod walk;

use std::fs::File;
use std::os::fd::AsRawFd;
use std::path::Path;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, sync_channel};

use anyhow::{Context, Result, ensure};
use luft_extents::{RESERVE, Shared, Space};
use rustix::fs::{statvfs, syncfs};

use batch::Engine;
use clones::Clones;
use deep::Deep;
use transfer::{Completed, Transfer};
use walk::Walk;

/// How much a file or folder counts next to the bytes it holds.
const ENTRY: u64 = 64 << 10;
const REMOVED: u64 = ENTRY / 2;
const BLOCK: u64 = 512;
const TRIM: libc::c_ulong = 0xC018_5879;

#[derive(Default)]
pub struct Progress {
    pub done: AtomicU64,
    pub total: AtomicU64,
}

impl Progress {
    pub fn percent(&self) -> Option<u64> {
        let total = self.total.load(Ordering::Relaxed);
        (total > 0).then(|| (self.done.load(Ordering::Relaxed) * 100 / total).min(99))
    }

    fn add(&self, units: u64) {
        self.done.fetch_add(units, Ordering::Relaxed);
    }
}

fn units(space: &Space) -> u64 {
    space.data + space.entries * ENTRY
}

fn free(volume: &Path) -> Result<u64> {
    let stats = statvfs(volume)?;
    Ok(stats.f_frsize * stats.f_bavail)
}

/// Tells the drive or the image under a volume which space the volume doesn't use any more.
pub fn give_back(volume: &Path) -> Result<()> {
    let everything = [0, u64::MAX, 0];
    let trimmed = unsafe {
        libc::ioctl(
            File::open(volume)?.as_raw_fd(),
            TRIM as _,
            &raw const everything,
        )
    };
    if trimmed != 0 {
        return Err(std::io::Error::last_os_error()).context("Couldn't free unused space");
    }
    Ok(())
}

/// Copies a file system next to itself, with what its files share still shared.
pub fn tree(from: &Path, to: &Path, progress: &Progress) -> Result<()> {
    let shared = Shared::read(File::open(from)?)?;
    let space = Space::of(from, &shared)?;
    progress.total.store(units(&space), Ordering::Relaxed);
    let limit = luft_extents::batch(free(to)?);
    copy(from, to, shared, progress, limit, None)
}

/// Moves a home into its own volume, which lies on the file system it comes from. When both
/// don't fit at once, large files are emptied as soon as their copies are safe.
///
/// The progress leaves room for checking the copy and deleting the source, which follow.
pub fn import(from: &Path, to: &Path, progress: &Progress) -> Result<()> {
    let root = to.parent().context("Missing home volume")?;
    let started = Transfer::started(root)?;
    let begun = started || to.read_dir()?.next().is_some();
    if begun {
        give_back(root)?;
        syncfs(File::open(from)?)?;
    }
    let shared = Shared::read(File::open(from)?)?;
    let space = Space::of(from, &shared)?;
    let free = free(from)?;
    let limit = luft_extents::batch(free);
    let mut releasing = started;
    if !begun {
        ensure!(
            space.whole() <= self::free(to)?,
            "Home volume is too small for the import"
        );
        releasing = space.whole() + RESERVE > free;
        ensure!(
            !releasing || space.least(limit) <= free,
            "Not enough working space for the largest file and files that must be kept"
        );
    }
    let mut transfer = None;
    if releasing {
        ensure!(
            crate::disk::in_initrd()?,
            "Limited-space imports require offline startup"
        );
        let completed = transfer::read(from, root)?;
        transfer = Some((Transfer::new(from, root, completed.len())?, completed));
    }
    let moved = transfer
        .iter()
        .flat_map(|(_, completed)| completed.values());
    let moved = moved.map(|receipt| receipt.allocated).sum::<u64>();
    let total = 2 * (units(&space) + moved) + space.entries * REMOVED;
    progress.total.store(total, Ordering::Relaxed);
    copy(from, to, shared, progress, limit, transfer)
}

/// Checks a copy that an earlier run finished.
pub fn check(from: &Path, to: &Path, progress: &Progress) -> Result<()> {
    let space = Space::of(to, &Shared::default())?;
    let total = units(&space) + space.entries * REMOVED;
    progress.total.store(total, Ordering::Relaxed);
    verify::tree(from, to, progress)
}

fn copy(
    from: &Path,
    to: &Path,
    shared: Shared,
    progress: &Progress,
    limit: u64,
    transfer: Option<(Transfer, Completed)>,
) -> Result<()> {
    let (transfer, completed) = transfer.unzip();
    let engine = Engine {
        clones: Clones::new(shared),
        progress,
        releasing: transfer.is_some(),
        late: Mutex::default(),
        deep: Deep::default(),
    };
    let target = File::open(to)?;
    let (batches, waiting) = sync_channel(1);
    let (filled, unsettled) = sync_channel(1);
    let (settled, done) = channel();
    let walked = std::thread::scope(|scope| {
        let engine = &engine;
        let target = &target;
        let filling = scope.spawn(move || engine.fill(waiting, filled, done, 3 * limit));
        let settling =
            scope.spawn(move || engine.settle(from, target, transfer, unsettled, settled));
        let walked = Walk::new(
            from,
            to,
            engine,
            limit,
            completed.unwrap_or_default(),
            batches,
        )
        .run();
        let filled = filling.join().expect("copy stage");
        settling.join().expect("copy stage")?;
        filled?;
        walked
    })?;
    for (path, flags) in engine.late.into_inner().expect("late attributes") {
        flags.add_late(&path)?;
    }
    for subvolume in walked {
        file::set_read_only(&subvolume, true)?;
    }
    syncfs(&target)?;
    Ok(())
}
