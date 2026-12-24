use std::os::fd::OwnedFd;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use rustix::event::{EventfdFlags, PollFd, PollFlags, Timespec, eventfd, poll};
use rustix::io::{self, Errno};

#[derive(Clone)]
pub struct Wake(Arc<State>);

struct State {
    fd: OwnedFd,
    battery: AtomicBool,
}

pub(super) enum Event {
    Files,
    Request,
    Timeout,
}

impl Wake {
    pub fn new() -> io::Result<Self> {
        Ok(Self(Arc::new(State {
            fd: eventfd(0, EventfdFlags::CLOEXEC | EventfdFlags::NONBLOCK)?,
            battery: AtomicBool::new(true),
        })))
    }

    pub(super) fn on_battery(&self) -> bool {
        self.0.battery.load(Ordering::Relaxed)
    }

    pub fn power(&self, battery: bool) {
        if self.0.battery.swap(battery, Ordering::Relaxed) != battery {
            self.request();
        }
    }

    pub fn request(&self) {
        let _ = io::write(&self.0.fd, &1u64.to_ne_bytes());
    }

    pub(super) fn wait(
        &self,
        watcher: Option<&OwnedFd>,
        deadline: Option<Instant>,
    ) -> io::Result<Event> {
        let request = PollFd::new(&self.0.fd, PollFlags::IN);
        let mut fds = [
            request,
            PollFd::new(watcher.unwrap_or(&self.0.fd), PollFlags::IN),
        ];
        let count = if watcher.is_some() { 2 } else { 1 };
        loop {
            let timeout = deadline.map(|at| {
                Timespec::try_from(at.saturating_duration_since(Instant::now())).unwrap()
            });
            match poll(&mut fds[..count], timeout.as_ref()) {
                Err(Errno::INTR) => continue,
                Err(error) => return Err(error),
                Ok(0) => return Ok(Event::Timeout),
                Ok(_)
                    if fds[..count].iter().any(|fd| {
                        fd.revents()
                            .intersects(PollFlags::NVAL | PollFlags::ERR | PollFlags::HUP)
                    }) =>
                {
                    return Err(Errno::IO);
                }
                Ok(_) if fds[1].revents().contains(PollFlags::IN) => return Ok(Event::Files),
                Ok(_) => {
                    io::read(&self.0.fd, &mut [0; 8])?;
                    return Ok(Event::Request);
                }
            }
        }
    }
}
