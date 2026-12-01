mod administrators;
mod desktop;
mod guard;
mod places;

use futures_util::StreamExt;
use inotify::{Inotify, WatchMask};
use luft_policy::{Follow, Policy};
use tokio::signal::unix::{SignalKind, signal};

use guard::{Blocked, Guard};

const ACCOUNTS: &str = "/etc";
const GROUPS: &str = "group";
const BUFFER: usize = 4096;

fn blocked(policy: &Policy) -> Blocked {
    let apps = &policy.apps.blocked;
    Blocked {
        places: places::blocked(apps),
        flatpaks: apps.iter().cloned().collect(),
        administrators: administrators::uids().into_iter().collect(),
    }
}

/// Keeps the kernel's checks in place while the policy blocks any app, and takes them away
/// while it blocks none, so they cost nothing then.
fn follow(guard: &mut Option<Guard>, policy: &Policy) -> anyhow::Result<()> {
    if policy.apps.blocked.is_empty() {
        *guard = None;
        return Ok(());
    }
    let mut attached = match guard.take() {
        Some(attached) => attached,
        None => Guard::start()?,
    };
    attached.update(blocked(policy))?;
    *guard = Some(attached);
    Ok(())
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> anyhow::Result<()> {
    let mut policy = Follow::start()?;
    let mut guard = None;
    follow(&mut guard, policy.current())?;
    let accounts = Inotify::init()?;
    accounts
        .watches()
        .add(ACCOUNTS, WatchMask::MOVED_TO | WatchMask::CLOSE_WRITE)?;
    let mut accounts = accounts.into_event_stream(vec![0; BUFFER])?;
    let mut terminate = signal(SignalKind::terminate())?;
    loop {
        tokio::select! {
            changed = policy.changed() => {
                changed?;
            }
            Some(event) = accounts.next() => {
                if event?.name.is_none_or(|name| name != GROUPS) {
                    continue;
                }
            }
            _ = terminate.recv() => return Ok(()),
        }
        follow(&mut guard, policy.current())?;
    }
}
