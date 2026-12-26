use std::fs;
use std::io;
use std::os::fd::{AsRawFd, OwnedFd};
use std::path::Path;

use super::nodes::{Nodes, owned};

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
        let nodes = Nodes::watch(libc::IN_DELETE)?;
        while present(node, plugged) {
            if nodes.wait(self.stopping.as_raw_fd(), libc::POLLIN, None)? {
                return Ok(false);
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
