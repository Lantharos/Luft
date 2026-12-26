use std::collections::HashSet;
use std::fs::File;
use std::io;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex};

use crate::inode::{Child, Extent, Inode, Reader, Stored};
use crate::shared::Shared;

const SECTOR: u64 = 4096;
const CHECKSUM: u64 = 4;
const EXTENT_RECORD: u64 = 78;
const MIB: u64 = 1 << 20;
const GIB: u64 = 1 << 30;

/// What a volume keeps free after a copy that leaves its source alone.
pub const RESERVE: u64 = 256 * MIB;

/// How much is copied before it's made safe, on a volume with `free` bytes left.
pub fn batch(free: u64) -> u64 {
    (free / 16).clamp(16 * MIB, GIB)
}

/// What a folder's copy takes up, counted by what lies on the disk: compressed data by its
/// compressed size, and data several files share once.
#[derive(Debug, Default)]
pub struct Space {
    pub entries: u64,
    pub data: u64,
    pub stored: u64,
    /// The part of `stored` that stays in use until the whole copy is complete.
    pub kept: u64,
    /// The part of `stored` that stays in use even then, because something else shares it.
    pub outside: u64,
    /// The largest file that can be emptied once it's copied.
    pub largest: u64,
    metadata: u64,
    extents: u64,
}

struct Use {
    start: u64,
    bytes: u64,
    stored: u64,
    releasable: bool,
}

#[derive(Default)]
struct Tally {
    space: Space,
    shared: Vec<Use>,
}

#[derive(Default)]
struct Waiting {
    folders: Vec<(u64, u64)>,
    busy: usize,
    failed: bool,
}

struct Walk<'a> {
    volume: &'a File,
    shared: &'a Shared,
    waiting: Mutex<Waiting>,
    changed: Condvar,
    linked: Mutex<HashSet<(u64, u64)>>,
}

fn copied(extent: &Extent, stored: &Stored) -> u64 {
    if stored.bytes >= stored.expanded {
        return extent.length;
    }
    let share = u128::from(extent.length) * u128::from(stored.bytes) / u128::from(stored.expanded);
    (share as u64).next_multiple_of(SECTOR)
}

impl Tally {
    fn count(&mut self, tree: u64, inode: &Inode, shared: &Shared) {
        let releasable = tree == 0 && inode.releasable();
        let mut file = 0;
        for extent in &inode.extents {
            self.space.data += extent.length;
            let Some(stored) = &extent.stored else {
                continue;
            };
            let bytes = copied(extent, stored);
            file += bytes;
            if tree != 0 || shared.uses(stored.start) > 1 {
                self.shared.push(Use {
                    start: stored.start,
                    bytes,
                    stored: stored.bytes,
                    releasable,
                });
                continue;
            }
            self.space.extents += 1;
            self.space.stored += bytes;
            if !releasable {
                self.space.kept += bytes;
            }
        }
        if releasable {
            self.space.largest = self.space.largest.max(file);
        }
    }

    fn add(&mut self, other: Self) {
        self.space.entries += other.space.entries;
        self.space.data += other.space.data;
        self.space.stored += other.space.stored;
        self.space.kept += other.space.kept;
        self.space.outside += other.space.outside;
        self.space.largest = self.space.largest.max(other.space.largest);
        self.space.metadata += other.space.metadata;
        self.space.extents += other.space.extents;
        self.shared.extend(other.shared);
    }

    fn settle(mut self, shared: &Shared) -> Space {
        self.shared.sort_unstable_by_key(|used| used.start);
        for uses in self.shared.chunk_by(|a, b| a.start == b.start) {
            let bytes = uses
                .iter()
                .map(|used| used.bytes)
                .sum::<u64>()
                .min(uses[0].stored);
            self.space.extents += uses.len() as u64;
            self.space.stored += bytes;
            let outside = (uses.len() as u64) < shared.uses(uses[0].start);
            if outside {
                self.space.outside += bytes;
            }
            if outside || uses.iter().any(|used| !used.releasable) {
                self.space.kept += bytes;
            }
        }
        self.space
    }
}

impl Walk<'_> {
    fn next(&self) -> Option<(u64, u64)> {
        let mut waiting = self.waiting.lock().unwrap();
        loop {
            if waiting.failed {
                return None;
            }
            if let Some(folder) = waiting.folders.pop() {
                waiting.busy += 1;
                return Some(folder);
            }
            if waiting.busy == 0 {
                return None;
            }
            waiting = self.changed.wait(waiting).unwrap();
        }
    }

    fn folder(
        &self,
        reader: &mut Reader,
        tally: &mut Tally,
        (tree, number): (u64, u64),
    ) -> io::Result<()> {
        let mut children = Vec::new();
        let folder = reader.read(self.volume, tree, number, |child| children.push(child))?;
        tally.space.metadata += folder.metadata;
        tally.space.entries += children.len() as u64;
        let mut folders = Vec::new();
        for Child {
            tree: owner,
            inode: number,
            directory,
        } in children
        {
            if directory {
                if owner == tree || self.linked.lock().unwrap().insert((owner, number)) {
                    folders.push((owner, number));
                }
                continue;
            }
            let inode = reader.read(self.volume, owner, number, |_| ())?;
            if inode.links > 1 && !self.linked.lock().unwrap().insert((owner, number)) {
                continue;
            }
            tally.space.metadata += inode.metadata;
            tally.count(owner, &inode, self.shared);
        }
        self.waiting.lock().unwrap().folders.append(&mut folders);
        Ok(())
    }

    fn work(&self) -> io::Result<Tally> {
        let mut reader = Reader::default();
        let mut tally = Tally::default();
        while let Some(folder) = self.next() {
            let read = self.folder(&mut reader, &mut tally, folder);
            let mut waiting = self.waiting.lock().unwrap();
            waiting.busy -= 1;
            waiting.failed |= read.is_err();
            drop(waiting);
            self.changed.notify_all();
            read?;
        }
        Ok(tally)
    }
}

impl Space {
    pub fn of(folder: &Path, shared: &Shared) -> io::Result<Self> {
        let volume = File::open(folder)?;
        let walk = Walk {
            volume: &volume,
            shared,
            waiting: Mutex::new(Waiting {
                folders: vec![(0, volume.metadata()?.ino())],
                ..Waiting::default()
            }),
            changed: Condvar::new(),
            linked: Mutex::default(),
        };
        let mut all = Tally::default();
        std::thread::scope(|scope| {
            let workers: Vec<_> = (0..std::thread::available_parallelism()?.get())
                .map(|_| scope.spawn(|| walk.work()))
                .collect();
            for worker in workers {
                all.add(worker.join().unwrap()?);
            }
            io::Result::Ok(())
        })?;
        Ok(all.settle(shared))
    }

    /// The metadata of a copy. A new volume writes it twice, in blocks that are about three
    /// quarters full, and takes a while to give back the ones it replaces.
    fn metadata(&self) -> u64 {
        let checksums = self.stored / SECTOR * CHECKSUM;
        (self.metadata + checksums + self.extents * EXTENT_RECORD) / 3 * 10
    }

    fn margin(&self) -> u64 {
        16 * MIB + self.stored / 64
    }

    /// The room for a copy next to the source.
    pub fn whole(&self) -> u64 {
        self.stored + self.metadata() + self.margin()
    }

    /// How much more is in use once a copy has replaced the source.
    fn growth(&self) -> u64 {
        self.outside + self.metadata() + self.margin()
    }

    /// The room for a copy that empties large files as soon as they're safe in it.
    pub fn least(&self, batch: u64) -> u64 {
        self.kept + self.metadata() + (self.largest + batch).max(3 * batch) + self.margin()
    }
}

/// What Btrfs may set aside for more metadata on a volume of this size while homes are moved,
/// always twice and in chunks of up to 1 GiB. It doesn't count as free from then on.
fn set_aside(volume: u64) -> u64 {
    (volume / 5).clamp(RESERVE, 2 * GIB)
}

/// How many bytes more than `free` it takes to move homes one after another, with `spare` bytes
/// left over. Each is deleted once its copy is complete.
fn short(homes: &[Space], free: u64, spare: u64) -> u64 {
    let mut short = 0;
    loop {
        let batch = batch(free + short);
        let mut grown = 0;
        let mut most = 0;
        for home in homes {
            let needed = grown + (home.whole() + RESERVE).min(home.least(batch));
            most = most.max(needed + needed / 32 + spare);
            grown += home.growth();
        }
        if most <= free + short {
            return short;
        }
        short = most - free;
    }
}

/// Homes that are to move into encrypted volumes of their own on the file system they're on.
pub struct Moving {
    homes: Vec<Space>,
    free: u64,
    volume: u64,
}

impl Moving {
    /// Measures the homes, on a file system that gets back `returning` bytes before they move.
    pub fn measure(homes: &[PathBuf], returning: u64) -> io::Result<Self> {
        let first = homes.first().ok_or(io::ErrorKind::InvalidInput)?;
        let stats = rustix::fs::statvfs(first)?;
        let shared = Shared::read(File::open(first)?)?;
        Ok(Self {
            homes: homes
                .iter()
                .map(|home| Space::of(home, &shared))
                .collect::<io::Result<_>>()?,
            free: stats.f_frsize * stats.f_bavail + returning,
            volume: stats.f_frsize * stats.f_blocks,
        })
    }

    /// How many bytes to free so that they can move once the file system has shrunk by `leaving`
    /// bytes. `0` means that they fit.
    pub fn missing(&self, leaving: u64) -> u64 {
        let volume = self.volume.saturating_sub(leaving);
        let larger = self
            .homes
            .iter()
            .map(|home| home.whole().saturating_sub(volume))
            .fold(leaving.saturating_sub(self.free), u64::max);
        larger + short(&self.homes, self.free + larger - leaving, set_aside(volume))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn homes_fit_once_the_missing_space_is_free() {
        let home = |kept, largest| Space {
            entries: 1_000_000,
            data: 600 * GIB,
            stored: 400 * GIB,
            kept,
            outside: 10 * GIB,
            largest,
            metadata: GIB,
            extents: 2_000_000,
        };
        let homes = [home(180 * GIB, 30 * GIB), home(20 * GIB, 2 * GIB)];
        let free = 2 * GIB;
        let enough = free + short(&homes, free, GIB);
        assert_eq!(short(&homes, enough, GIB), 0);
        assert!(homes[0].least(batch(enough)) < enough);
        assert!((220 * GIB..240 * GIB).contains(&enough));
    }
}
