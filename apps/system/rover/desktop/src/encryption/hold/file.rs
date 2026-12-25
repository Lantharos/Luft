//! Holds an opened file's decrypted copy while an app shows it: locks each
//! save again, and removes the copy once no window shows it and no app has it
//! open, when the screen locks, or when the session ends.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

use futures_util::StreamExt;
use luft_app::watch::{FolderWatcher, Report, Watch, WatchMask};
use tokio::signal::unix::{SignalKind, signal};
use tokio::sync::mpsc;
use zbus::Connection;

use super::claim::Claimed;
use super::{Kept, notice, session};
use crate::encryption::files;
use crate::encryption::lock::Lock;

const LOOK_EVERY: Duration = Duration::from_secs(2);
const UNUSED_FOR: Duration = Duration::from_secs(6);
const NEVER_SHOWN_AFTER: Duration = Duration::from_secs(90);

#[derive(PartialEq)]
struct Stamp {
    modified: Option<SystemTime>,
    length: u64,
    inode: u64,
}

fn stamp(path: &Path) -> Option<Stamp> {
    use std::os::unix::fs::MetadataExt;
    let metadata = fs::metadata(path).ok()?;
    Some(Stamp {
        modified: metadata.modified().ok(),
        length: metadata.len(),
        inode: metadata.ino(),
    })
}

struct Held {
    encrypted: PathBuf,
    plain: PathBuf,
    lock: Option<Lock>,
}

/// Opens the copy in the app for its type.
pub fn launch(claimed: &Claimed) -> Result<(), String> {
    let claim = claimed.claim.as_ref().ok_or("the claim says nothing")?;
    crate::details::inspect::open_with::launch_default(
        &claim.plain.to_string_lossy(),
        claim.token.as_deref(),
    )
    .map(drop)
}

pub async fn hold(claimed: Claimed) -> Result<(), String> {
    let claim = claimed.claim.as_ref().ok_or("the claim says nothing")?;
    let lock = claim
        .editable
        .then(|| {
            Lock::of(&super::claim::stanzas(&claim.header))
                .ok()
                .flatten()
        })
        .flatten();
    let held = Held {
        encrypted: claim.encrypted.clone(),
        plain: claim.plain.clone(),
        lock,
    };
    let connection = Connection::session()
        .await
        .map_err(|error| error.to_string())?;
    let mut stored = stamp(&held.plain);
    let mut failing = false;
    let (changed, mut changes) = mpsc::unbounded_channel();
    let watcher = FolderWatcher::spawn(
        Watch {
            events: WatchMask::CLOSE_WRITE | WatchMask::MOVED_TO | WatchMask::CREATE,
            report: Report::Folders,
            quiet: Duration::from_millis(300),
            latest: Duration::from_secs(2),
        },
        move |_| {
            let _ = changed.send(());
        },
    )
    .map_err(files::failed)?;
    watcher
        .watch([claimed.folder.clone()])
        .map_err(files::failed)?;

    let mut ending = signal(SignalKind::terminate()).map_err(files::failed)?;
    let mut hanging_up = signal(SignalKind::hangup()).map_err(files::failed)?;
    let locked = session::screen_locked(&connection);
    tokio::pin!(locked);
    let mut windows = session::watch_windows(&connection).await;
    let mut looking = tokio::time::interval(LOOK_EVERY);
    let started = Instant::now();
    let mut last_used: Option<Instant> = None;
    let mut document = None;
    let mut shown_in_window = false;

    loop {
        let should_poll = windows.is_none() || !shown_in_window;
        tokio::select! {
            () = &mut locked => break,
            _ = ending.recv() => break,
            _ = hanging_up.recv() => break,
            Some(()) = changes.recv() => match held.store(&mut stored) {
                Ok(()) => failing = false,
                Err(reason) => {
                    if !failing {
                        notice::not_saved(&connection, &held.encrypted, &reason).await;
                    }
                    failing = true;
                }
            },
            event = async {
                match windows.as_mut() {
                    Some(stream) => stream.next().await,
                    None => std::future::pending().await,
                }
            } => {
                if event.is_none() {
                    windows = None;
                }
                if document.is_none() {
                    document = session::portal_document(&connection, &held.plain).await;
                }
                let was_shown = shown_in_window;
                shown_in_window = held.shown_in_window(&connection).await;
                if shown_in_window || was_shown {
                    last_used = Some(Instant::now());
                }
                if !shown_in_window {
                    looking.reset_after(LOOK_EVERY);
                }
            }
            _ = looking.tick(), if should_poll => {
                if document.is_none() {
                    document = session::portal_document(&connection, &held.plain).await;
                }
                shown_in_window = held.shown_in_window(&connection).await;
                if shown_in_window || held.open_somewhere(document.as_ref().map(|(_, shown)| shown)).await {
                    last_used = Some(Instant::now());
                } else if last_used.map_or(started.elapsed() > NEVER_SHOWN_AFTER, |used| used.elapsed() > UNUSED_FOR) {
                    break;
                }
            }
        }
    }

    drop(watcher);
    if let Some((id, _)) = &document {
        session::forget_document(&connection, id).await;
    }
    let kept = held.keep(&stored);
    if kept.is_ok() {
        super::let_go(&held.plain);
    }
    notice::closed(&connection, &held.encrypted, &kept).await;
    drop(claimed);
    Ok(())
}

impl Held {
    fn changed(&self, stored: &Option<Stamp>) -> bool {
        let now = stamp(&self.plain);
        now.is_some() && now != *stored
    }

    fn store(&self, stored: &mut Option<Stamp>) -> Result<(), String> {
        let now = stamp(&self.plain);
        if let Some(lock) = &self.lock
            && self.changed(stored)
        {
            files::store(&self.plain, &self.encrypted, lock)?;
            *stored = now;
        }
        Ok(())
    }

    /// Locks every change away, beside the file when it can't take it, so the
    /// copy can go.
    fn keep(&self, stored: &Option<Stamp>) -> Result<Kept, String> {
        match &self.lock {
            Some(lock) if self.changed(stored) => {
                super::keep_edits(&self.plain, &self.encrypted, lock)
            }
            _ => Ok(Kept::InPlace),
        }
    }

    async fn shown_in_window(&self, connection: &Connection) -> bool {
        let Some(name) = self.plain.file_name().map(|name| name.to_string_lossy()) else {
            return false;
        };
        session::window_titles(connection)
            .await
            .iter()
            .any(|title| title.contains(name.as_ref()))
    }

    async fn open_somewhere(&self, shown: Option<&PathBuf>) -> bool {
        let paths: Vec<PathBuf> = [Some(&self.plain), shown]
            .into_iter()
            .flatten()
            .cloned()
            .collect();
        tokio::task::spawn_blocking(move || session::open_anywhere(&paths))
            .await
            .unwrap_or(false)
    }
}
