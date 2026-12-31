use std::fs::{self, File};
use std::os::unix::fs::MetadataExt;
use std::path::Path;
use std::time::{Duration, Instant};
use std::{iter, thread};

use anyhow::{Context, Result};
use luft_storage::btrfs::Volume;
use luft_storage::reserve;
use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::fs::{statvfs, syncfs};
use rustix::ioctl::{Updater, ioctl, opcode};

use super::{STATE, home};
use crate::disk::layout;
use crate::system::host::blocks;
use crate::system::host::command::Tool;

const MIB: u64 = 1 << 20;
const LEAST: u64 = 512 * MIB;
const NOTICEABLE: u64 = 256 * MIB;
const FILLED_EACH_SECOND: u64 = 256 * MIB;
const SOONEST: Duration = Duration::from_secs(10);
const LATEST: Duration = Duration::from_mins(5);

pub(super) struct Space {
    pub(super) size: u64,
    free: u64,
}

impl Space {
    pub(super) fn at(path: &Path) -> Result<Self> {
        let stats = statvfs(path)?;
        Ok(Self {
            size: stats.f_blocks * stats.f_frsize,
            free: stats.f_bavail * stats.f_frsize,
        })
    }
}

/// The machine volume without what the system keeps for itself.
fn shared() -> Result<Space> {
    let machine = Space::at(Path::new(STATE))?;
    let reserve = reserve(machine.size);
    Ok(Space {
        size: machine.size - reserve,
        free: machine.free.saturating_sub(reserve),
    })
}

fn resize(volume: &str, size: &str) -> Result<()> {
    Tool::new("btrfs")
        .args(["filesystem", "resize", "--enqueue"])
        .arg(format!("1:{size}"))
        .arg(volume)
        .unhurried()
        .status()
        .with_context(|| format!("The file system on {volume} couldn't change its size"))
}

/// What homes may still fill.
pub(in crate::disk) fn spare() -> Result<u64> {
    Ok(shared()?.free)
}

struct Home {
    path: String,
    size: u64,
    stored: u64,
}

impl Home {
    fn opened() -> Result<Vec<Self>> {
        let mut homes = Vec::new();
        for image in fs::read_dir(Path::new(STATE).join("homes"))? {
            let image = image?;
            let name = image.file_name();
            let Some(id) = name.to_str().and_then(|name| name.strip_suffix(".home")) else {
                continue;
            };
            let (path, _) = home(id);
            if blocks::mount_at(&path).is_some() {
                homes.push(Self {
                    size: Space::at(Path::new(&path))?.size,
                    stored: image.metadata()?.blocks() * 512,
                    path,
                });
            }
        }
        Ok(homes)
    }

    /// The size this home should have to store `share` more, unless it's close to that already.
    fn wanted(&self, share: u64, largest: u64) -> Option<u64> {
        let wanted = (self.stored + share).min(largest);
        (wanted.abs_diff(self.size) > NOTICEABLE.max(share / 16)).then_some(wanted)
    }

    /// Resizes this home, or takes one step towards that: when it gets smaller, one chunk at a
    /// time moves out of the way.
    fn resize(&self, wanted: u64) -> Result<()> {
        let last = last_chunk(&self.path)?;
        let size = if last.end > wanted {
            last.start.max(wanted)
        } else {
            wanted
        };
        resize(&self.path, &size.to_string())
    }
}

#[repr(C)]
struct Search {
    tree: u64,
    objects: [u64; 2],
    offsets: [u64; 2],
    transactions: [u64; 2],
    kinds: [u32; 2],
    items: u32,
    reserved: [u32; 9],
    found: [u8; 3992],
}

const DEVICE_TREE: u64 = 4;
const DEVICE_EXTENT: u32 = 204;
const HEADER: usize = 32;

fn last_chunk(path: &str) -> Result<std::ops::Range<u64>> {
    let volume = File::open(path)?;
    let mut last = 0..0;
    loop {
        let mut search = Search {
            tree: DEVICE_TREE,
            objects: [1, 1],
            offsets: [last.end, u64::MAX],
            transactions: [0, u64::MAX],
            kinds: [DEVICE_EXTENT, DEVICE_EXTENT],
            items: u32::MAX,
            reserved: [0; 9],
            found: [0; 3992],
        };
        // SAFETY: BTRFS_IOC_TREE_SEARCH reads and fills a btrfs_ioctl_search_args, which Search
        // matches.
        unsafe {
            ioctl(
                &volume,
                Updater::<{ opcode::read_write::<Search>(0x94, 17) }, _>::new(&mut search),
            )?;
        }
        if search.items == 0 {
            return Ok(last);
        }
        let number = |at: usize| -> Result<u64> {
            let bytes = search.found.get(at..at + 8).context("Incomplete answer")?;
            Ok(u64::from_le_bytes(bytes.try_into()?))
        };
        let mut at = 0;
        for _ in 0..search.items {
            let start = number(at + 16)?;
            let kind_and_length = number(at + 24)?;
            at += HEADER;
            last = start..start + number(at + 24)?;
            at += (kind_and_length >> 32) as usize;
        }
    }
}

/// Brings every open home to the size that what's left on the machine volume allows, and says how
/// long that holds. Without an open home there is nothing to look after.
fn settle() -> Result<Option<Duration>> {
    let mut written = false;
    loop {
        let working = layout::wait_claim()?;
        let began = Instant::now();
        let homes = Home::opened()?;
        if homes.is_empty() {
            return Ok(None);
        }
        let shared = shared()?;
        let share = (shared.free / homes.len() as u64).max(LEAST);
        let unfit = homes
            .iter()
            .find_map(|home| Some((home, home.wanted(share, shared.size)?)));
        let Some((home, wanted)) = unfit else {
            let holds = Duration::from_secs(shared.free / FILLED_EACH_SECOND);
            return Ok(Some(holds.clamp(SOONEST, LATEST)));
        };
        if written {
            if Volume::at(Path::new(&home.path))?.busy()? {
                return Ok(Some(SOONEST));
            }
            home.resize(wanted)?;
            drop(working);
            thread::sleep(began.elapsed());
        } else {
            drop(working);
            syncfs(File::open(STATE)?)?;
            written = true;
        }
    }
}

/// Lets the machine volume's file system use all of its partition.
pub(in crate::disk) fn fill() -> Result<()> {
    resize(STATE, "max")
}

/// Has the machine volume and every open home keep room for their metadata to grow.
fn tidy() -> Result<()> {
    let _working = layout::wait_claim()?;
    let homes = Home::opened()?.into_iter().map(|home| home.path);
    for path in iter::once(STATE.to_owned()).chain(homes) {
        let volume = Volume::at(Path::new(&path))?;
        if volume.needs_tidying()? {
            volume
                .tidy()
                .with_context(|| format!("Btrfs didn't start on {path}"))?;
        }
    }
    Ok(())
}

/// Shares what is left on the machine volume between the open homes, whenever one is opened or
/// closed, when swap grows and as the volume fills up.
pub fn share() -> Result<()> {
    let changes = [
        File::open("/proc/self/mountinfo")?,
        File::open("/proc/swaps")?,
    ];
    if let Err(error) = fill() {
        eprintln!("Couldn't use all of the encrypted partition: {error:#}");
    }
    loop {
        if let Err(error) = tidy() {
            eprintln!("Couldn't have Btrfs tidy up the open volumes: {error:#}");
        }
        let wait = settle().unwrap_or_else(|error| {
            eprintln!("Couldn't adjust the homes to the space that's left: {error:#}");
            Some(LATEST)
        });
        let wait = wait.map(Timespec::try_from).transpose()?;
        poll(
            &mut changes
                .each_ref()
                .map(|file| PollFd::new(file, PollFlags::PRI)),
            wait.as_ref(),
        )?;
    }
}
