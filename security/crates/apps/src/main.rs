mod confinement;
mod desktop;
mod guard;
mod places;

use std::fs::{self, File};
use std::path::Path;

use futures_util::StreamExt;
use inotify::{Inotify, WatchMask};
use luft_identity::accounts;
use luft_policy::{Follow, KIOSK_APPLIED, KIOSK_UNLOCKED, Policy};
use tokio::io::Interest;
use tokio::io::unix::AsyncFd;
use tokio::signal::unix::{SignalKind, signal};

use guard::{Blocked, EVERYONE, Guard};

const ACCOUNTS: &str = "/etc";
const ACCOUNT_FILES: [&str; 2] = ["group", "passwd"];
const BUFFER: usize = 4096;
const MOUNTS: &str = "/proc/self/mountinfo";

fn blocked(policy: &Policy) -> (Blocked, String) {
    let apps = &policy.apps.blocked;
    let mut blocked = Blocked {
        places: places::of(apps.iter().map(String::as_str))
            .into_iter()
            .map(|place| (place, EVERYONE))
            .collect(),
        administrators: accounts::administrators().into_iter().collect(),
        ..Blocked::default()
    };
    for app in apps {
        blocked.apps.entry(app.clone()).or_default().blocked |= EVERYONE;
    }
    if !policy.apps.downloaded {
        blocked.system_only = EVERYONE;
        blocked.filesystems = places::system_filesystems();
    }
    let unlocked = confinement::add(&mut blocked, policy);
    (blocked, unlocked)
}

/// Keeps the kernel's checks in place while the policy blocks or confines anything, and
/// takes them away while it doesn't, so they cost nothing then. Notes the accounts let out
/// once the kernel follows them.
fn follow(guard: &mut Option<Guard>, policy: &Policy) -> anyhow::Result<()> {
    let (blocked, unlocked) = blocked(policy);
    if blocked.is_empty() {
        *guard = None;
    } else {
        let mut attached = match guard.take() {
            Some(attached) => attached,
            None => Guard::start()?,
        };
        attached.update(blocked)?;
        *guard = Some(attached);
    }
    let applied = Path::new(KIOSK_APPLIED);
    let staging = applied.with_extension("tmp");
    let written = fs::write(&staging, unlocked).and_then(|()| fs::rename(&staging, applied));
    if let Err(error) = written {
        let _ = fs::remove_file(&staging);
        eprintln!("Couldn't note the unlocked accounts in {KIOSK_APPLIED}: {error}");
    }
    Ok(())
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> anyhow::Result<()> {
    luft_dbus::panics::report();
    let mut policy = Follow::start()?;
    let watched = Inotify::init()?;
    let accounts = watched
        .watches()
        .add(ACCOUNTS, WatchMask::MOVED_TO | WatchMask::CLOSE_WRITE)?;
    let unlocked = Path::new(KIOSK_UNLOCKED);
    watched.watches().add(
        unlocked
            .parent()
            .expect("a folder holds the unlocked accounts"),
        WatchMask::MOVED_TO | WatchMask::CLOSE_WRITE | WatchMask::DELETE,
    )?;
    let mut watched = watched.into_event_stream(vec![0; BUFFER])?;
    // SAFETY: the File owns its descriptor for as long as the AsyncFd holds it.
    let mounts =
        unsafe { AsyncFd::register_with_interest(File::open(MOUNTS)?, Interest::PRIORITY) }?;
    let mut guard = None;
    follow(&mut guard, policy.current())?;
    let mut terminate = signal(SignalKind::terminate())?;
    loop {
        tokio::select! {
            changed = policy.changed() => {
                changed?;
            }
            Some(event) = watched.next() => {
                let event = event?;
                let name = event.name.as_deref().and_then(|name| name.to_str());
                let relevant = if event.wd == accounts {
                    name.is_some_and(|name| ACCOUNT_FILES.contains(&name))
                } else {
                    name.is_some_and(|name| unlocked.file_name().is_some_and(|file| file == name))
                };
                if !relevant {
                    continue;
                }
            }
            mounted = mounts.ready(Interest::PRIORITY), if guard.is_some() => {
                mounted?.clear_ready();
            }
            _ = terminate.recv() => return Ok(()),
        }
        follow(&mut guard, policy.current())?;
    }
}
