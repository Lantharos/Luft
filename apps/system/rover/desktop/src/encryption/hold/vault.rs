//! Holds an unlocked vault: locks it when the screen locks or the session
//! ends, and lets go once it's locked some other way.

use std::path::PathBuf;
use std::time::Duration;

use tokio::signal::unix::{SignalKind, signal};
use zbus::Connection;

use super::session;
use crate::encryption::{files, vault};

const LOOK_EVERY: Duration = Duration::from_secs(2);

pub async fn hold(folder: PathBuf) -> Result<(), String> {
    let connection = Connection::session()
        .await
        .map_err(|error| error.to_string())?;
    let mut ending = signal(SignalKind::terminate()).map_err(files::failed)?;
    let mut hanging_up = signal(SignalKind::hangup()).map_err(files::failed)?;
    let locked = session::screen_locked(&connection);
    tokio::pin!(locked);
    let mut looking = tokio::time::interval(LOOK_EVERY);
    loop {
        tokio::select! {
            () = &mut locked => break,
            _ = ending.recv() => break,
            _ = hanging_up.recv() => break,
            _ = looking.tick() => {
                if !vault::open_folders().contains(&folder) {
                    vault::forget(&folder);
                    let _ = std::fs::remove_dir(&folder);
                    return Ok(());
                }
            }
        }
    }
    vault::lock(&folder)
}
