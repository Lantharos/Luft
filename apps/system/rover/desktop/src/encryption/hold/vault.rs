//! Holds an unlocked vault: locks it when the screen locks or the session
//! ends, and lets go once it's locked some other way.

use std::fs::File;
use std::path::PathBuf;

use tokio::io::Interest;
use tokio::io::unix::AsyncFd;
use tokio::signal::unix::{SignalKind, signal};
use zbus::Connection;

use super::session;
use crate::encryption::{files, vault};

const MOUNTS: &str = "/proc/self/mountinfo";

pub async fn hold(folder: PathBuf) -> Result<(), String> {
    let connection = Connection::session()
        .await
        .map_err(|error| error.to_string())?;
    let mut ending = signal(SignalKind::terminate()).map_err(files::failed)?;
    let mut hanging_up = signal(SignalKind::hangup()).map_err(files::failed)?;
    let locked = session::screen_locked(&connection);
    tokio::pin!(locked);
    let mounts = File::open(MOUNTS).map_err(files::failed)?;
    // SAFETY: the File owns its descriptor for as long as the AsyncFd holds it.
    let mounts = unsafe { AsyncFd::register_with_interest(mounts, Interest::PRIORITY) }
        .map_err(|error| files::failed(error.into()))?;
    loop {
        if !vault::open_folders().contains(&folder) {
            vault::forget(&folder);
            let _ = std::fs::remove_dir(&folder);
            return Ok(());
        }
        tokio::select! {
            () = &mut locked => break,
            _ = ending.recv() => break,
            _ = hanging_up.recv() => break,
            mounted = mounts.ready(Interest::PRIORITY) => {
                mounted.map_err(files::failed)?.clear_ready();
            }
        }
    }
    vault::lock(&folder)
}
