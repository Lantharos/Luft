//! Keeping a machine as it is: sleeping, snapshots and copies. Drives are
//! copied by sharing their blocks, and memory is saved by QEMU while the
//! machine is paused, so each takes about as long as writing what's in use.

use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use anyhow::Result;
use luft_machines::types::{Origin, Snapshot, State};

use super::{DISK, Entry, Hub, SLEEP, SLEEP_PARTIAL, SLEEP_READY, THROWAWAY, THUMBNAIL};
use crate::config::{Config, new_id, now, write_atomically};
use crate::error::{gone, invalid, not_now, unsupported};
use crate::files;
use crate::qemu;
use crate::qemu::args;
use crate::qemu::run::{Run, Saving};
use crate::qemu::screen::{self, THUMBNAIL_WIDTH};

const STATE: &str = "state";
const READY: &str = "ready";
const PICTURE: &str = "picture.png";

fn memory_unsupported() -> anyhow::Error {
    unsupported(
        "Machines with accelerated graphics can't keep what's running. Shut it down instead.",
    )
}

async fn picture(run: &Run) -> Option<Vec<u8>> {
    let screen = run.screen().await.ok()?;
    tokio::task::spawn_blocking(move || {
        Some(screen::png(
            &screen::shrink(&screen, THUMBNAIL_WIDTH).ok()?,
            false,
        ))
    })
    .await
    .ok()?
}

/// Copies a machine's drive and firmware settings into `to`. A drive that
/// grows from another of the machine's own, as a fresh machine's run does,
/// takes a copy of that one along, so later changes to it can't reach the copy.
async fn copy_drives(from: &Path, drive: &Path, to: &Path, host: &crate::host::Host) -> Result<()> {
    files::drive_folder(to)?;
    let copied = to.join(DISK);
    files::clone(drive, &copied)?;
    if let Some(backing) = qemu::backing(drive).await?
        && Path::new(&backing).starts_with(from)
    {
        let base = to.join("base.qcow2");
        files::clone(Path::new(&backing), &base)?;
        qemu::rebase(&copied, &base).await?;
    }
    let vars = args::vars_file(from, host);
    files::clone(&vars, &args::vars_file(to, host))?;
    if from.join("tpm").is_dir() {
        files::clone_tree(&from.join("tpm"), &to.join("tpm"))?;
    }
    Ok(())
}

fn drive(folder: &Path, config: &Config, running: bool) -> std::path::PathBuf {
    let throwaway = folder.join(THROWAWAY);
    if config.fresh && (running || throwaway.exists()) {
        throwaway
    } else {
        folder.join(DISK)
    }
}

/// Pauses a running machine, keeps its memory in `state` and its drives in
/// `to`, then lets it go on unless `leave_paused`.
async fn keep_running(hub: &Hub, id: &str, run: &Run, to: &Path, leave_paused: bool) -> Result<()> {
    let folder = hub.paths.machine(id);
    let config = hub.config(id)?;
    let was_paused = *run.paused.borrow();
    run.stop().await?;
    let kept = async {
        if config.can_save_memory() {
            run.save(&to.join(STATE), Saving::Everything).await?;
            if *run.ready.borrow() {
                std::fs::write(to.join(READY), b"")?;
            }
        }
        copy_drives(&folder, &drive(&folder, &config, true), to, &hub.host).await
    }
    .await;
    if !leave_paused && !was_paused {
        run.cont().await?;
    }
    kept
}

/// Keeps what's running on the disk and stops the machine; starting it
/// again wakes it where it was in about a second.
pub async fn sleep(hub: &Arc<Hub>, id: &str) -> Result<()> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let config = hub.config(id)?;
    if !config.can_save_memory() {
        return Err(memory_unsupported());
    }
    let run = hub
        .run(id)?
        .ok_or_else(|| not_now("The machine isn't running."))?;
    hub.update(id, |entry| entry.state = State::Saving).await;
    let folder = hub.paths.machine(id);
    let partial = folder.join(SLEEP_PARTIAL);
    let saved = async {
        if let Some(png) = picture(&run).await {
            write_atomically(&folder.join(THUMBNAIL), &png)?;
            hub.thumbnails.keep(id, png);
        }
        run.stop().await?;
        run.save(&partial, Saving::Everything).await?;
        if *run.ready.borrow() {
            std::fs::write(folder.join(SLEEP_READY), b"")?;
        }
        std::fs::rename(&partial, folder.join(SLEEP))?;
        anyhow::Ok(())
    }
    .await;
    if let Err(error) = saved {
        let _ = files::remove_file(&partial);
        let _ = run.cont().await;
        hub.update(id, |entry| entry.state = State::Running).await;
        return Err(error);
    }
    run.quit().await?;
    run.wait_exit(Duration::from_secs(10)).await;
    Ok(())
}

pub async fn snapshot(hub: &Arc<Hub>, id: &str, name: &str) -> Result<String> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let snapshot = new_id();
    let to = hub.paths.snapshot(id, &snapshot);
    let folder = hub.paths.machine(id);
    let config = hub.config(id)?;
    let made = async {
        files::drive_folder(&to)?;
        match hub.run(id)? {
            Some(run) => {
                if let Some(png) = picture(&run).await {
                    write_atomically(&to.join(PICTURE), &png)?;
                }
                keep_running(hub, id, &run, &to, false).await?;
            }
            None => {
                copy_drives(&folder, &drive(&folder, &config, false), &to, &hub.host).await?;
                if folder.join(SLEEP).exists() {
                    files::clone(&folder.join(SLEEP), &to.join(STATE))?;
                    if folder.join(SLEEP_READY).exists() {
                        std::fs::write(to.join(READY), b"")?;
                    }
                }
                if folder.join(THUMBNAIL).exists() {
                    files::clone(&folder.join(THUMBNAIL), &to.join(PICTURE))?;
                }
            }
        }
        anyhow::Ok(())
    }
    .await;
    if let Err(error) = made {
        let _ = files::remove(&to);
        return Err(error);
    }
    let name = Some(name.trim())
        .filter(|name| !name.is_empty())
        .map_or_else(|| "Snapshot".to_owned(), str::to_owned);
    hub.save(id, |config| {
        config.snapshots.push(Snapshot {
            id: snapshot.clone(),
            name,
            created: now(),
            memory: to.join(STATE).exists(),
        });
    })?;
    hub.changed(id).await;
    Ok(snapshot)
}

fn valid_snapshot(config: &Config, snapshot: &str) -> Result<()> {
    let safe_name = !snapshot.is_empty()
        && snapshot != "."
        && snapshot != ".."
        && !snapshot.contains(['/', '\0']);
    if !safe_name || !config.snapshots.iter().any(|kept| kept.id == snapshot) {
        return Err(invalid("That snapshot isn't there anymore."));
    }
    Ok(())
}

/// Puts a machine back to a snapshot, switching it off first, and starts it
/// again from there when it was running.
pub async fn restore(hub: &Arc<Hub>, id: &str, snapshot: &str) -> Result<()> {
    let config = hub.config(id)?;
    valid_snapshot(&config, snapshot)?;
    let was_running = hub.run(id)?.is_some();
    super::lifecycle::stop(hub, id, true).await?;
    {
        let lock = hub.lock(id)?;
        let _held = lock.lock().await;
        let from = hub.paths.snapshot(id, snapshot);
        let folder = hub.paths.machine(id);
        for stale in [SLEEP, SLEEP_READY, THROWAWAY] {
            files::remove_file(&folder.join(stale))?;
        }
        files::clone(&from.join(DISK), &folder.join(DISK))?;
        if from.join("base.qcow2").exists() {
            let base = folder.join(format!("base-{snapshot}.qcow2"));
            files::clone(&from.join("base.qcow2"), &base)?;
            qemu::rebase(&folder.join(DISK), &base).await?;
        }
        files::clone(
            &args::vars_file(&from, &hub.host),
            &args::vars_file(&folder, &hub.host),
        )?;
        if from.join("tpm").is_dir() {
            files::remove(&folder.join("tpm"))?;
            files::clone_tree(&from.join("tpm"), &folder.join("tpm"))?;
        }
        if from.join(STATE).exists() {
            files::clone(&from.join(STATE), &folder.join(SLEEP))?;
            if from.join(READY).exists() {
                std::fs::write(folder.join(SLEEP_READY), b"")?;
            }
        }
        hub.save(id, |config| config.pristine = false)?;
        let asleep = folder.join(SLEEP).exists();
        hub.update(id, |entry| {
            entry.state = if asleep { State::Asleep } else { State::Off }
        })
        .await;
    }
    if was_running {
        super::lifecycle::start(hub, id).await?;
    }
    Ok(())
}

pub async fn delete_snapshot(hub: &Arc<Hub>, id: &str, snapshot: &str) -> Result<()> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let config = hub.config(id)?;
    valid_snapshot(&config, snapshot)?;
    files::remove(&hub.paths.snapshot(id, snapshot))?;
    hub.save(id, |config| {
        config.snapshots.retain(|kept| kept.id != snapshot)
    })?;
    hub.changed(id).await;
    Ok(())
}

pub fn snapshot_picture(hub: &Hub, id: &str, snapshot: &str) -> Result<Vec<u8>> {
    let config = hub.config(id)?;
    valid_snapshot(&config, snapshot).map_err(|_| gone())?;
    std::fs::read(hub.paths.snapshot(id, snapshot).join(PICTURE)).map_err(|_| gone())
}

/// Copies a machine into a new one. A running machine's copy starts where
/// the machine was, while the machine itself goes on.
pub async fn fork(hub: &Arc<Hub>, id: &str, name: &str, origin: Origin) -> Result<String> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let config = hub.config(id)?;
    let copy = new_id();
    let folder = hub.paths.machine(id);
    let to = hub.paths.machine(&copy);
    let made = async {
        files::drive_folder(&to)?;
        match hub.run(id)? {
            Some(run) => {
                keep_running(hub, id, &run, &to, false).await?;
                if to.join(STATE).exists() {
                    std::fs::rename(to.join(STATE), to.join(SLEEP))?;
                }
                if to.join(READY).exists() {
                    std::fs::rename(to.join(READY), to.join(SLEEP_READY))?;
                }
            }
            None => {
                copy_drives(&folder, &drive(&folder, &config, false), &to, &hub.host).await?;
                for kept in [SLEEP, SLEEP_READY, THUMBNAIL] {
                    if folder.join(kept).exists() {
                        files::clone(&folder.join(kept), &to.join(kept))?;
                    }
                }
            }
        }
        anyhow::Ok(())
    }
    .await;
    if let Err(error) = made {
        let _ = files::remove(&to);
        return Err(error);
    }
    let name = Some(name.trim())
        .filter(|name| !name.is_empty())
        .map_or_else(|| format!("{} copy", config.name), str::to_owned);
    let copied = Config {
        name,
        origin,
        created: now(),
        pristine: config.pristine && !config.fresh,
        snapshots: Vec::new(),
        ..config
    };
    copied.save(&to)?;
    let state = if to.join(SLEEP).exists() {
        State::Asleep
    } else {
        State::Off
    };
    hub.insert(copy.clone(), Entry::new(copied, state));
    hub.changed(&copy).await;
    Ok(copy)
}
