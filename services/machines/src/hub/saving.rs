//! Keeping a machine as it is: sleeping, snapshots and copies. Drives are
//! copied by sharing their blocks, and memory is saved by QEMU while the
//! machine is paused, so each takes about as long as writing what's in use.

use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::time::Duration;

use anyhow::Result;
use luft_machines::types::{Origin, Snapshot, State};

use super::{
    DISK, Entry, Hub, SCREEN, SLEEP, SLEEP_PARTIAL, SLEEP_READY, SLEEP_SETUP, THROWAWAY, THUMBNAIL,
    drives, lifecycle,
};
use crate::config::{Config, new_id, now, write_atomically};
use crate::error::{gone, invalid, not_now, unsupported};
use crate::files;
use crate::qemu::run::{Run, Saving};
use crate::qemu::screen::{self, THUMBNAIL_WIDTH};
use crate::qemu::setup::{Keep, Setup};

fn memory_unsupported() -> anyhow::Error {
    unsupported(
        "Machines with accelerated graphics can't keep what's running. Shut it down instead.",
    )
}

/// Writes what the screen shows into a folder, whole and small, and gives back the small one.
async fn keep_screen(run: &Run, to: &Path) -> Result<Option<Vec<u8>>> {
    let Ok(screen) = run.screen().await else {
        return Ok(None);
    };
    let to = to.to_owned();
    tokio::task::spawn_blocking(move || {
        let small = screen::png(&screen::shrink(&screen, THUMBNAIL_WIDTH)?, false);
        write_atomically(&to.join(SCREEN), &screen::png(&screen, true))?;
        write_atomically(&to.join(THUMBNAIL), &small)?;
        Ok(Some(small))
    })
    .await?
}

/// Refuses copies while Windows installs itself, which a copy couldn't go on with.
fn refuse_installing(config: &Config) -> Result<()> {
    if config.installing {
        return Err(not_now("Wait until Windows is installed."));
    }
    Ok(())
}

/// Drops the memory a machine went to sleep with, for good: a power cut
/// can't bring it back onto a drive that changed since.
pub(super) fn forget_sleep(folder: &Path) -> Result<()> {
    for saved in [SLEEP, SLEEP_SETUP, SLEEP_READY] {
        files::remove_file(&folder.join(saved))?;
    }
    files::sync(folder)
}

/// Copies what a sleeping machine or a snapshot had running, for a machine
/// that goes on from the copied drive.
fn copy_sleep(from: &Path, to: &Path, keep: Keep) -> Result<()> {
    if !from.join(SLEEP).exists() {
        return Ok(());
    }
    Setup {
        keep,
        ..Setup::load(&from.join(SLEEP_SETUP))?
    }
    .save(&to.join(SLEEP_SETUP))?;
    for saved in [SLEEP_READY, SLEEP] {
        if from.join(saved).exists() {
            files::clone(&from.join(saved), &to.join(saved))?;
        }
    }
    Ok(())
}

/// Writes a paused machine's memory and what goes with it into a folder.
async fn save_memory(run: &Run, to: &Path, keep: Keep) -> Result<()> {
    let partial = to.join(SLEEP_PARTIAL);
    let saved = async {
        run.save(&partial, Saving::Everything).await?;
        Setup {
            keep,
            ..run.setup.clone()
        }
        .save(&to.join(SLEEP_SETUP))?;
        if *run.ready.borrow() {
            std::fs::write(to.join(SLEEP_READY), b"")?;
        }
        std::fs::rename(&partial, to.join(SLEEP))?;
        anyhow::Ok(())
    }
    .await;
    if saved.is_err() {
        let _ = files::remove_file(&partial);
        let _ = forget_sleep(to);
    }
    saved
}

/// Pauses a running machine, keeps its memory and drives in `to`, then lets
/// it go on.
async fn keep_running(hub: &Hub, id: &str, run: &Run, to: &Path) -> Result<()> {
    let folder = hub.paths.machine(id);
    let keep = Keep::unless(hub.config(id)?.fresh);
    let was_paused = *run.paused.borrow();
    run.held.store(!was_paused, Ordering::Relaxed);
    run.stop().await?;
    let kept = async {
        if run.setup.can_save_memory() {
            save_memory(run, to, keep).await?;
        }
        drives::copy(&folder, &drives::current(hub, id)?, to, &hub.host).await
    }
    .await;
    if !was_paused {
        run.cont().await?;
        run.held.store(false, Ordering::Relaxed);
    }
    kept
}

/// Copies a machine that's off or asleep into a folder.
async fn keep_stopped(hub: &Hub, id: &str, to: &Path) -> Result<()> {
    let folder = hub.paths.machine(id);
    drives::copy(&folder, &drives::current(hub, id)?, to, &hub.host).await?;
    copy_sleep(&folder, to, Keep::unless(hub.config(id)?.fresh))?;
    copy_screen(&folder, to)
}

/// Copies what a snapshot kept into the folder of a machine.
async fn copy_snapshot(hub: &Hub, id: &str, snapshot: &str, to: &Path, fresh: bool) -> Result<()> {
    let from = hub.paths.snapshot(id, snapshot);
    drives::copy(&from, &from.join(DISK), to, &hub.host).await?;
    copy_sleep(&from, to, Keep::unless(fresh))?;
    copy_screen(&from, to)
}

fn copy_screen(from: &Path, to: &Path) -> Result<()> {
    for picture in [SCREEN, THUMBNAIL] {
        if from.join(picture).exists() {
            files::clone(&from.join(picture), &to.join(picture))?;
        }
    }
    Ok(())
}

/// Keeps what's running on the disk and stops the machine; starting it
/// again wakes it where it was in about a second.
pub async fn sleep(hub: &Arc<Hub>, id: &str) -> Result<()> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let run = hub
        .run(id)?
        .ok_or_else(|| not_now("The machine isn't running."))?;
    if !run.setup.can_save_memory() {
        return Err(memory_unsupported());
    }
    hub.update(id, |entry| entry.state = State::Saving).await;
    let folder = hub.paths.machine(id);
    let saved = async {
        if let Some(png) = keep_screen(&run, &folder).await? {
            hub.thumbnails.keep(id, png);
        }
        run.stop().await?;
        save_memory(&run, &folder, run.setup.keep).await
    }
    .await;
    if let Err(error) = saved {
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
    refuse_installing(&hub.config(id)?)?;
    let made = async {
        files::drive_folder(&to)?;
        match hub.run(id)? {
            Some(run) => {
                keep_screen(&run, &to).await?;
                keep_running(hub, id, &run, &to).await
            }
            None => keep_stopped(hub, id, &to).await,
        }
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
            memory: to.join(SLEEP).exists(),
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
    let was_running = {
        let lock = hub.lock(id)?;
        let _held = lock.lock().await;
        let was_running = hub.run(id)?.is_some();
        lifecycle::halt(hub, id, true).await?;
        let from = hub.paths.snapshot(id, snapshot);
        let folder = hub.paths.machine(id);
        files::remove_file(&folder.join(THROWAWAY))?;
        hub.save(id, |config| config.pristine = false)?;
        drives::copy(&from, &from.join(DISK), &folder, &hub.host).await?;
        copy_sleep(&from, &folder, Keep::unless(config.fresh))?;
        let asleep = folder.join(SLEEP).exists();
        hub.update(id, |entry| {
            entry.state = if asleep { State::Asleep } else { State::Off }
        })
        .await;
        was_running
    };
    if was_running {
        lifecycle::start(hub, id).await?;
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

pub fn snapshot_picture(hub: &Hub, id: &str, snapshot: &str, picture: &str) -> Result<Vec<u8>> {
    let config = hub.config(id)?;
    valid_snapshot(&config, snapshot).map_err(|_| gone())?;
    std::fs::read(hub.paths.snapshot(id, snapshot).join(picture)).map_err(|_| gone())
}

/// Copies a machine into a new one, as it is now or as it was in one of its snapshots. A running
/// machine's copy starts where the machine was, while the machine itself goes on.
pub async fn fork(
    hub: &Arc<Hub>,
    id: &str,
    snapshot: Option<&str>,
    name: &str,
    origin: Origin,
) -> Result<String> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let config = hub.config(id)?;
    if let Some(snapshot) = snapshot {
        valid_snapshot(&config, snapshot)?;
    } else {
        refuse_installing(&config)?;
    }
    let copy = new_id();
    let to = hub.paths.machine(&copy);
    let same_drive = drives::current(hub, id)? == hub.paths.machine(id).join(DISK);
    let made = async {
        files::drive_folder(&to)?;
        match (snapshot, hub.run(id)?) {
            (Some(snapshot), _) => copy_snapshot(hub, id, snapshot, &to, config.fresh).await,
            (None, Some(run)) => keep_running(hub, id, &run, &to).await,
            (None, None) => keep_stopped(hub, id, &to).await,
        }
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
        pristine: config.pristine && same_drive && snapshot.is_none(),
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
