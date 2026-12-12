//! Whether the computer runs short of memory, from the kernel's pressure
//! stall information: a trigger that wakes this up when tasks stall on
//! memory, and nothing at all while they don't.

use std::fs::OpenOptions;
use std::io::Write;
use std::os::unix::fs::OpenOptionsExt;
use std::time::Duration;

use tokio::io::Interest;
use tokio::io::unix::AsyncFd;
use tokio::sync::watch;
use tokio::time::Instant;

const PRESSURE: &str = "/proc/pressure/memory";
/// Some task stalled on memory for 150 ms within two seconds, the shortest
/// window the kernel gives programs without privileges.
const TRIGGER: &[u8] = b"some 150000 2000000\0";
/// How long without stalls until the computer counts as having enough again.
const CALM_AFTER: Duration = Duration::from_secs(20);

pub async fn watch(pressure: watch::Sender<bool>) {
    let Ok(mut file) = OpenOptions::new()
        .read(true)
        .write(true)
        .custom_flags(libc::O_NONBLOCK)
        .open(PRESSURE)
    else {
        return;
    };
    if file.write_all(TRIGGER).is_err() {
        return;
    }
    // SAFETY: the AsyncFd owns the file, so its descriptor stays open and
    // the same for as long as it's registered.
    let Ok(trigger) = (unsafe { AsyncFd::register_with_interest(file, Interest::PRIORITY) }) else {
        return;
    };
    let mut calm = Instant::now();
    loop {
        tokio::select! {
            ready = trigger.ready(Interest::PRIORITY) => {
                let Ok(mut ready) = ready else { return };
                ready.clear_ready();
                calm = Instant::now() + CALM_AFTER;
                pressure.send_if_modified(|short| !std::mem::replace(short, true));
            }
            () = tokio::time::sleep_until(calm), if *pressure.borrow() => {
                pressure.send_replace(false);
            }
        }
    }
}
