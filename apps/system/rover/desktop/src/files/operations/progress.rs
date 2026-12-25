use std::cell::Cell;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::Path;

use super::OperationsQueue;

/// How far the work of one operation got, which waits while the operation is
/// paused and fails once it's cancelled.
pub struct Progress<'a> {
    queue: &'a OperationsQueue,
    id: &'a str,
    bytes: Cell<u64>,
    items: Cell<usize>,
}

impl<'a> Progress<'a> {
    pub fn new(queue: &'a OperationsQueue, id: &'a str) -> Self {
        Self {
            queue,
            id,
            bytes: Cell::new(0),
            items: Cell::new(0),
        }
    }

    pub fn guard(&self) -> io::Result<()> {
        self.queue.guard(self.id).map_err(io::Error::other)
    }

    pub fn item(&self, path: &Path) {
        self.items.set(self.items.get() + 1);
        self.report(Some(path));
    }

    pub fn leave_out(&self) {
        self.queue.leave_out(self.id);
    }

    pub fn add(&self, bytes: u64) -> io::Result<()> {
        self.guard()?;
        self.bytes.set(self.bytes.get() + bytes);
        self.report(None);
        Ok(())
    }

    /// Starts on `path` with this much of the work behind it.
    pub fn start(&self, path: &Path, bytes: u64, items: usize) {
        self.bytes.set(bytes);
        self.items.set(items);
        self.report(Some(path));
    }

    /// Reads that count as work done.
    pub fn counted<R>(&self, inner: R) -> Followed<'_, 'a, R> {
        Followed {
            inner,
            progress: self,
            counts: true,
        }
    }

    /// Reads that only check work already counted.
    pub fn guarded<R>(&self, inner: R) -> Followed<'_, 'a, R> {
        Followed {
            inner,
            progress: self,
            counts: false,
        }
    }

    fn report(&self, path: Option<&Path>) {
        self.queue.update_progress(
            self.id,
            path.map(|path| path.to_string_lossy().into_owned()),
            self.bytes.get(),
            self.items.get(),
        );
    }
}

pub struct Followed<'a, 'p, R> {
    inner: R,
    progress: &'a Progress<'p>,
    counts: bool,
}

impl<R: Read> Read for Followed<'_, '_, R> {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        if !self.counts {
            self.progress.guard()?;
            return self.inner.read(buffer);
        }
        let read = self.inner.read(buffer)?;
        self.progress.add(read as u64)?;
        Ok(read)
    }
}

impl<R: Seek> Seek for Followed<'_, '_, R> {
    fn seek(&mut self, position: SeekFrom) -> io::Result<u64> {
        self.inner.seek(position)
    }
}
