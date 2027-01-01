use crate::l10n::L10N;
use luft_i18n::t;
use std::fs::File;
use std::io;
use std::os::fd::{AsRawFd, OwnedFd};
use std::os::unix::fs::FileExt;
use std::time::{Duration, Instant};

use crate::events::{Event, Events};

use super::MoveProgress;
use super::buffer::Buffer;
use super::journal::{Edges, Journal};
use crate::udisks::{self, BLOCK, no_options};

const CHUNK: u64 = 32 * 1024 * 1024;
const STASH: u64 = 128 * 1024 * 1024;
const RECORD_EVERY: u64 = 1024 * 1024 * 1024;
const REPORT_EVERY: Duration = Duration::from_millis(250);

/// A drive that's read and written directly. What's in memory of a whole drive can be older than
/// what its partitions wrote, for as long as one of them is in use.
pub struct Disk(File);

fn direct(file: &File) -> io::Result<()> {
    let flags = unsafe { libc::fcntl(file.as_raw_fd(), libc::F_GETFL) };
    if flags >= 0
        && unsafe { libc::fcntl(file.as_raw_fd(), libc::F_SETFL, flags | libc::O_DIRECT) } == 0
    {
        return Ok(());
    }
    Err(io::Error::last_os_error())
}

impl Disk {
    #[cfg(test)]
    pub fn over(file: File) -> Self {
        Self(file)
    }

    pub async fn open(block: &str) -> Result<Self, String> {
        let descriptor: zbus::OwnedFd =
            udisks::call(block, BLOCK, "OpenDevice", &("rw", no_options())).await?;
        let file = File::from(OwnedFd::from(descriptor));
        direct(&file).map_err(|error| error.to_string())?;
        Ok(Self(file))
    }

    pub fn read(&self, offset: u64, length: u64) -> Result<Buffer, String> {
        let mut buffer = Buffer::zeroed(length as usize);
        self.read_into(offset, &mut buffer)?;
        Ok(buffer)
    }

    fn read_into(&self, offset: u64, buffer: &mut [u8]) -> Result<(), String> {
        self.0
            .read_exact_at(buffer, offset)
            .map_err(|error| error.to_string())
    }

    pub fn write(&self, offset: u64, bytes: &[u8]) -> Result<(), String> {
        self.0
            .write_all_at(bytes, offset)
            .map_err(|error| error.to_string())
    }

    pub fn sync(&self) -> Result<(), String> {
        self.0.sync_all().map_err(|error| error.to_string())
    }

    pub fn restore(&self, edges: &Edges, tail_start: u64) -> Result<(), String> {
        self.write(0, &edges.head)?;
        self.write(tail_start, &edges.tail)?;
        self.sync()?;
        let restored = *self.read(0, edges.head.len() as u64)? == *edges.head
            && *self.read(tail_start, edges.tail.len() as u64)? == *edges.tail;
        if !restored {
            return Err(t!(L10N, "disks-move-start-mismatch"));
        }
        Ok(())
    }

    fn carry(&self, journal: &Journal, copied: u64, bytes: &[u8]) -> Result<(), String> {
        let plan = &journal.plan;
        let position = if plan.to > plan.entry.offset {
            plan.tail_start() - copied - bytes.len() as u64
        } else {
            plan.head() + copied
        };
        self.write(plan.to + position, bytes)
    }

    fn fetch(&self, journal: &Journal, copied: u64, bytes: &mut [u8]) -> Result<(), String> {
        let plan = &journal.plan;
        let position = if plan.to > plan.entry.offset {
            plan.tail_start() - copied - bytes.len() as u64
        } else {
            plan.head() + copied
        };
        self.read_into(plan.entry.offset + position, bytes)
    }

    fn land_stash(&self, journal: &mut Journal, buffer: &mut [u8]) -> Result<u64, String> {
        let bytes = &mut buffer[..journal.stashed as usize];
        journal
            .read_stash(bytes)
            .map_err(|error| error.to_string())?;
        self.carry(journal, journal.copied, bytes)?;
        self.sync()?;
        let copied = journal.copied + journal.stashed;
        journal.advance(copied).map_err(|error| error.to_string())?;
        Ok(copied)
    }

    pub fn copy_body(&self, events: &Events, journal: &mut Journal) -> Result<(), String> {
        let total = journal.plan.body();
        let stashing = journal.plan.overlaps();
        let stride = if stashing { STASH } else { CHUNK };
        let mut buffer = Buffer::zeroed(stride.min(total) as usize);
        let mut copied = journal.copied;
        let mut recorded = copied;
        let mut reported = Instant::now();
        if journal.stashed > 0 {
            copied = self.land_stash(journal, &mut buffer)?;
        }
        while copied < total {
            let length = (buffer.len() as u64).min(total - copied) as usize;
            self.fetch(journal, copied, &mut buffer[..length])?;
            if stashing {
                journal
                    .stash(&buffer[..length])
                    .map_err(|error| error.to_string())?;
                copied = self.land_stash(journal, &mut buffer)?;
            } else {
                self.carry(journal, copied, &buffer[..length])?;
                copied += length as u64;
                if copied - recorded >= RECORD_EVERY || copied == total {
                    self.sync()?;
                    journal.advance(copied).map_err(|error| error.to_string())?;
                    recorded = copied;
                }
            }
            if reported.elapsed() >= REPORT_EVERY {
                reported = Instant::now();
                events.emit(Event::Move(MoveProgress { copied, total }));
            }
        }
        events.emit(Event::Move(MoveProgress { copied, total }));
        Ok(())
    }
}
