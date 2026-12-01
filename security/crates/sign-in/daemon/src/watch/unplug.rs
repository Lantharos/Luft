use std::fs;
use std::io;
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd};
use std::path::Path;

const DEV: &std::ffi::CStr = c"/dev";
const HIDRAW: &str = "/sys/class/hidraw";

/// The HID device behind `/dev/hidrawN`, whose name counts up with every
/// device the kernel adds, so a key plugged in again never has the same.
pub fn device(node: &str) -> Option<String> {
    let path = fs::canonicalize(
        Path::new(HIDRAW)
            .join(Path::new(node).file_name()?)
            .join("device"),
    )
    .ok()?;
    path.into_os_string().into_string().ok()
}

/// Whether the key behind `node` is still the one that was plugged in.
pub fn present(node: &str, plugged: &str) -> bool {
    device(node).as_deref() == Some(plugged)
}

fn owned(fd: i32) -> io::Result<OwnedFd> {
    if fd < 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(unsafe { OwnedFd::from_raw_fd(fd) })
    }
}

/// Waits for a security key to be taken out, from the moment its device
/// node goes away, until [`Unplug::stop`] is called from elsewhere.
pub struct Unplug {
    stopping: OwnedFd,
}

impl Unplug {
    pub fn new() -> io::Result<Self> {
        Ok(Self {
            stopping: owned(unsafe { libc::eventfd(0, libc::EFD_CLOEXEC) })?,
        })
    }

    /// Whether the key came out, rather than the wait being stopped.
    pub fn wait(&self, node: &str, plugged: &str) -> io::Result<bool> {
        let events = owned(unsafe { libc::inotify_init1(libc::IN_CLOEXEC) })?;
        if unsafe { libc::inotify_add_watch(events.as_raw_fd(), DEV.as_ptr(), libc::IN_DELETE) } < 0
        {
            return Err(io::Error::last_os_error());
        }
        let mut buffer = [0u8; 4096];
        while present(node, plugged) {
            let mut ready = [
                libc::pollfd {
                    fd: events.as_raw_fd(),
                    events: libc::POLLIN,
                    revents: 0,
                },
                libc::pollfd {
                    fd: self.stopping.as_raw_fd(),
                    events: libc::POLLIN,
                    revents: 0,
                },
            ];
            if unsafe { libc::poll(ready.as_mut_ptr(), 2, -1) } < 0 {
                let error = io::Error::last_os_error();
                if error.kind() == io::ErrorKind::Interrupted {
                    continue;
                }
                return Err(error);
            }
            if ready[1].revents != 0 {
                return Ok(false);
            }
            if unsafe { libc::read(events.as_raw_fd(), buffer.as_mut_ptr().cast(), buffer.len()) }
                < 0
            {
                return Err(io::Error::last_os_error());
            }
        }
        Ok(true)
    }

    pub fn stop(&self) {
        let one = 1u64;
        unsafe {
            libc::write(
                self.stopping.as_raw_fd(),
                (&raw const one).cast(),
                size_of::<u64>(),
            )
        };
    }
}
