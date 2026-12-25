use std::io;
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd, RawFd};
use std::time::Duration;

const DEV: &std::ffi::CStr = c"/dev";

pub fn owned(fd: i32) -> io::Result<OwnedFd> {
    if fd < 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(unsafe { OwnedFd::from_raw_fd(fd) })
    }
}

/// Changes to the device nodes in `/dev`.
pub struct Nodes(OwnedFd);

impl Nodes {
    pub fn watch(changes: u32) -> io::Result<Self> {
        let events = owned(unsafe { libc::inotify_init1(libc::IN_CLOEXEC) })?;
        if unsafe { libc::inotify_add_watch(events.as_raw_fd(), DEV.as_ptr(), changes) } < 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(Self(events))
    }

    /// Waits for a change, or for `interrupt` to report one of `events`,
    /// which makes this answer true. Without `patience` it waits for good.
    pub fn wait(
        &self,
        interrupt: RawFd,
        events: i16,
        patience: Option<Duration>,
    ) -> io::Result<bool> {
        let mut ready = [
            libc::pollfd {
                fd: self.0.as_raw_fd(),
                events: libc::POLLIN,
                revents: 0,
            },
            libc::pollfd {
                fd: interrupt,
                events,
                revents: 0,
            },
        ];
        let timeout = patience.map_or(-1, |patience| {
            i32::try_from(patience.as_millis()).unwrap_or(i32::MAX)
        });
        if unsafe { libc::poll(ready.as_mut_ptr(), 2, timeout) } < 0 {
            let error = io::Error::last_os_error();
            return match error.kind() {
                io::ErrorKind::Interrupted => Ok(false),
                _ => Err(error),
            };
        }
        if ready[1].revents != 0 {
            return Ok(true);
        }
        let mut buffer = [0u8; 4096];
        if ready[0].revents != 0
            && unsafe { libc::read(self.0.as_raw_fd(), buffer.as_mut_ptr().cast(), buffer.len()) }
                < 0
        {
            return Err(io::Error::last_os_error());
        }
        Ok(false)
    }
}
