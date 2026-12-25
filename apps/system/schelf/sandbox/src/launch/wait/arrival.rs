use std::fs::File;
use std::mem::MaybeUninit;
use std::os::fd::{AsFd, BorrowedFd, OwnedFd};
use std::path::Path;
use std::time::Instant;

use rustix::event::{PollFd, PollFlags, Timespec, poll};
use rustix::fs::inotify;
use rustix::io::{Errno, retry_on_intr};

const MOUNTS: &str = "/proc/self/mountinfo";

/// Sleeps until `changes` reports one of `flags`. False when `process` ended or `until` came
/// first.
fn woken(
    changes: BorrowedFd,
    flags: PollFlags,
    process: Option<BorrowedFd>,
    until: Instant,
) -> Result<bool, String> {
    let mut polled = vec![PollFd::from_borrowed_fd(changes, flags)];
    polled.extend(process.map(|process| PollFd::from_borrowed_fd(process, PollFlags::IN)));
    retry_on_intr(|| {
        let left = until.saturating_duration_since(Instant::now());
        let left = Timespec::try_from(left).map_err(|_| Errno::INVAL)?;
        poll(&mut polled, Some(&left))
    })
    .map_err(|error| error.to_string())?;
    Ok(!polled[0].revents().is_empty())
}

/// Tells when something appears in the folders it watches.
pub struct Arrivals(OwnedFd);

impl Arrivals {
    pub fn new() -> Result<Self, String> {
        inotify::init(inotify::CreateFlags::NONBLOCK | inotify::CreateFlags::CLOEXEC)
            .map(Self)
            .map_err(|error| error.to_string())
    }

    /// Watches `folder`, once it's there.
    pub fn watch(&self, folder: &Path) -> Result<(), String> {
        let flags = inotify::WatchFlags::CREATE
            | inotify::WatchFlags::MOVED_TO
            | inotify::WatchFlags::ONLYDIR;
        match inotify::add_watch(&self.0, folder, flags) {
            Ok(_) | Err(Errno::NOENT) => Ok(()),
            Err(error) => Err(error.to_string()),
        }
    }

    /// Waits for the next arrival. False when `process` ended or `until` came first.
    pub fn next(&self, process: Option<BorrowedFd>, until: Instant) -> Result<bool, String> {
        let arrived = woken(self.0.as_fd(), PollFlags::IN, process, until)?;
        let mut buffer = [MaybeUninit::uninit(); 4096];
        let mut events = inotify::Reader::new(&self.0, &mut buffer);
        while events.next().is_ok() {}
        Ok(arrived)
    }
}

/// Tells when something is mounted or unmounted after it was opened.
pub struct Mounts(File);

impl Mounts {
    pub fn open() -> Result<Self, String> {
        File::open(MOUNTS)
            .map(Self)
            .map_err(|error| error.to_string())
    }

    /// Waits for the next change. False when `process` ended or `until` came first.
    pub fn next(&self, process: BorrowedFd, until: Instant) -> Result<bool, String> {
        woken(self.0.as_fd(), PollFlags::PRI, Some(process), until)
    }
}
