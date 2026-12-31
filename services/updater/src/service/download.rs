use std::io::ErrorKind;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::Ordering;

use anyhow::anyhow;
use luft_dbus::idle::Idle;
use tokio::sync::mpsc;
use zbus::Connection;
use zbus::object_server::InterfaceRef;

use super::interface::{Change, Updater};
use crate::bootc::{Fetch, staged_version};
use crate::schedule;

const SYSTEM_PACKAGES: &str = "/var/lib/luft/system-packages/packages";
const PACKAGES: &str = "com.lantharos.Packages1";
const PACKAGES_PATH: &str = "/com/lantharos/Packages1";
const STAGED: &str = "/var/lib/updater/staged";
const FOUND: &str = "/var/lib/updater/found";

pub async fn follow(
    updater: InterfaceRef<Updater>,
    fetch: Fetch,
    scheduled: bool,
    change: Change,
    idle: Arc<Idle>,
) {
    let _activity = idle.hold();
    let (sender, mut fetched) = mpsc::unbounded_channel();
    let work = tokio::task::spawn_blocking(move || {
        fetch.follow(|bytes| {
            let _ = sender.send(bytes);
        })
    });
    let emitter = updater.signal_emitter();
    while let Some(bytes) = fetched.recv().await {
        let inner = updater.get().await;
        inner.downloaded.store(bytes, Ordering::Relaxed);
        let _ = inner.downloaded_changed(emitter).await;
    }
    let result = work
        .await
        .unwrap_or_else(|_| Err(anyhow!("The updater stopped unexpectedly.").into()));
    if result.is_ok() && change.stages() {
        building(&updater, true).await;
        build_system_packages(emitter.connection()).await;
        building(&updater, false).await;
        announce_staged().await;
    }
    let inner = updater.get().await;
    *inner.downloading.lock().expect("download lock") = None;
    let _ = inner.downloading_changed(emitter).await;
    if scheduled
        && !result.as_ref().is_err_and(|failure| failure.broke_off)
        && let Err(error) = inner.checked(emitter).await
    {
        eprintln!("Noting the check for updates: {error}");
    }
    let error = match result {
        Ok(()) => {
            if change.moves() {
                inner.arrive().await;
            }
            if scheduled && change.stages() {
                let _ = Updater::update_found(emitter, true).await;
            }
            String::new()
        }
        Err(failure) => {
            let error = format!("{:#}", failure.error);
            if scheduled {
                eprintln!("Downloading the update: {error}");
            }
            error
        }
    };
    let _ = Updater::finished(emitter, &error).await;
}

async fn building(updater: &InterfaceRef<Updater>, building: bool) {
    let inner = updater.get().await;
    inner.building.store(building, Ordering::Relaxed);
    let _ = inner.building_changed(updater.signal_emitter()).await;
}

async fn system_packages(connection: &Connection, method: &str) {
    if !Path::new(SYSTEM_PACKAGES).exists() {
        return;
    }
    let done = connection
        .call_method(Some(PACKAGES), PACKAGES_PATH, Some(PACKAGES), method, &())
        .await;
    if let Err(error) = done {
        eprintln!("{method} of the system packages: {error}");
    }
}

/// Has the system packages built for the version that was just staged, so they're ready when
/// it starts.
async fn build_system_packages(connection: &Connection) {
    system_packages(connection, "Rebuild").await;
}

fn note(file: &str, text: &str) {
    if let Err(error) = std::fs::write(file, text) {
        eprintln!("Writing {file}: {error}");
    }
}

/// Lets the people signed in have their apps' updates downloaded for the version just staged,
/// by writing its name to a file their sessions watch.
async fn announce_staged() {
    match tokio::task::spawn_blocking(staged_version).await {
        Ok(Ok(version)) => note(STAGED, &version),
        Ok(Err(error)) => eprintln!("Naming the downloaded version: {error:#}"),
        Err(error) => eprintln!("Naming the downloaded version: {error}"),
    }
    forget_found();
}

/// Keeps for sessions that start later that there's an update nobody downloaded yet.
pub fn note_found() {
    note(FOUND, &schedule::now().to_string());
}

pub fn forget_found() {
    if let Err(error) = std::fs::remove_file(FOUND)
        && error.kind() != ErrorKind::NotFound
    {
        eprintln!("Removing {FOUND}: {error}");
    }
}

/// Has the system packages brought up to their newest versions, for every version of Luft on
/// the computer.
pub async fn update_system_packages(connection: Connection, idle: Arc<Idle>) {
    let _activity = idle.hold();
    system_packages(&connection, "Update").await;
}
