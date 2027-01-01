//! Starting, stopping, pausing and deleting machines, and following them
//! while they run.

use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::time::Duration;

use anyhow::Result;
use luft_machines::types::{Kind, Preparing, State, Step};

use super::creating;
use super::launching::launch;
use super::saving::forget_sleep;
use super::{DISK, Hub, SLEEP, THROWAWAY};
use crate::error::not_now;
use crate::files;
use crate::luft;
use crate::memory;
use crate::qemu::process;
use crate::qemu::run::Run;
use crate::qemu::setup::Keep;
use crate::seamless;
use crate::windows;

const SHUT_DOWN_WITHIN: Duration = Duration::from_secs(120);

async fn wait_prepared(hub: &Hub, id: &str) -> Result<()> {
    let mut prepared = hub.with(id, |entry| entry.prepared.subscribe())?;
    prepared
        .wait_for(|prepared| *prepared)
        .await
        .map_err(|_| not_now("The machine was deleted while it was prepared"))?;
    Ok(())
}

/// Prepares a machine once more when an earlier try left it without a drive.
async fn prepare_again(hub: &Arc<Hub>, id: &str) -> Result<()> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    if hub.paths.machine(id).join(DISK).exists() || hub.state(id)? == State::Preparing {
        return Ok(());
    }
    let kind = hub.config(id)?.kind;
    if kind != Kind::Disc {
        hub.update(id, |entry| {
            entry.state = State::Preparing;
            entry.problem = None;
            entry.prepared.send_replace(false);
        })
        .await;
        creating::prepare(hub, id, kind);
    }
    Ok(())
}

/// Starts a machine: wakes it if it sleeps, starts it from its warm template
/// while it still is that template, and from cold otherwise.
pub async fn start(hub: &Arc<Hub>, id: &str) -> Result<()> {
    prepare_again(hub, id).await?;
    wait_prepared(hub, id).await?;
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let (config, state, problem) = hub.with(id, |entry| {
        (entry.config.clone(), entry.state, entry.problem.clone())
    })?;
    if state.is_running() {
        return Ok(());
    }
    if !hub.paths.machine(id).join(DISK).exists() {
        return Err(not_now(
            problem.unwrap_or_else(|| "This machine isn't ready yet.".to_owned()),
        ));
    }
    hub.update(id, |entry| {
        entry.state = State::Starting;
        entry.problem = None;
    })
    .await;
    match launch(hub, id, &config).await {
        Ok(run) => {
            adopt(hub, id, run).await;
            Ok(())
        }
        Err(error) => {
            let _ = files::remove(&hub.paths.run(id));
            let folder = hub.paths.machine(id);
            hub.update(id, |entry| {
                entry.state = if folder.join(SLEEP).exists() {
                    State::Asleep
                } else {
                    State::Off
                };
                entry.problem = Some(format!("{error:#}"));
            })
            .await;
            Err(error)
        }
    }
}

/// Follows a running machine until its QEMU exits.
pub async fn adopt(hub: &Arc<Hub>, id: &str, run: Arc<Run>) {
    let paused = *run.paused.borrow();
    hub.update(id, |entry| {
        if entry.config.installing {
            entry.preparing = Some(Preparing {
                step: Step::Installing,
                fraction: None,
            });
        }
        entry.run = Some(run.clone());
        entry.state = if paused {
            State::Paused
        } else {
            State::Running
        };
    })
    .await;
    memory::follow(hub, id, &run);
    let hub = hub.clone();
    let id = id.to_owned();
    tokio::spawn(async move {
        seamless::sync(&hub, &id).await;
        let mut alive = run.alive.subscribe();
        let mut paused = run.paused.subscribe();
        let mut ready = run.ready.subscribe();
        loop {
            tokio::select! {
                _ = async { alive.wait_for(|alive| !alive).await.is_ok() } => break,
                Ok(()) = paused.changed() => {
                    let paused = *paused.borrow_and_update();
                    if paused && run.held.load(Ordering::Relaxed) {
                        continue;
                    }
                    hub.update(&id, |entry| {
                        if matches!(entry.state, State::Running | State::Paused) {
                            entry.state = if paused { State::Paused } else { State::Running };
                        }
                    })
                    .await;
                }
                Ok(()) = ready.changed() => {
                    let ready = *ready.borrow_and_update();
                    if ready && hub.config(&id).is_ok_and(|config| config.installing) {
                        windows::installed(&hub, &id).await;
                    }
                    hub.changed(&id).await;
                    seamless::sync(&hub, &id).await;
                }
            }
        }
        exited(&hub, &id, &run).await;
        run.settled.send_replace(true);
    });
}

async fn exited(hub: &Arc<Hub>, id: &str, run: &Run) {
    let folder = hub.paths.machine(id);
    let asleep = folder.join(SLEEP).exists();
    if run.setup.keep == Keep::Throwaway && !asleep {
        let _ = files::remove_file(&folder.join(THROWAWAY));
    }
    let _ = files::remove(&hub.paths.run(id));
    let _ = process::gone(&hub.bus, id).await;
    hub.update(id, |entry| {
        entry.run = None;
        entry.usage = None;
        entry.sampled = None;
        entry.activity = None;
        entry.preparing = None;
        entry.state = if asleep { State::Asleep } else { State::Off };
    })
    .await;
    seamless::sync(hub, id).await;
}

fn running(hub: &Hub, id: &str) -> Result<Arc<Run>> {
    hub.run(id)?
        .ok_or_else(|| not_now("The machine isn't running."))
}

/// Presses a machine's power button, letting a paused one go on so it can
/// react, and waits until it's off. Returns whether it is.
async fn power_down(run: &Run) -> bool {
    if *run.paused.borrow() && run.cont().await.is_err() {
        return false;
    }
    let mut turn_off = run.turn_off.subscribe();
    run.qmp
        .call("system_powerdown", serde_json::json!({}))
        .await
        .is_ok()
        && tokio::select! {
            off = run.wait_exit(SHUT_DOWN_WITHIN) => off,
            _ = turn_off.wait_for(|turn_off| *turn_off) => false,
        }
}

/// Shuts a machine down as its power button would and waits until it's
/// off, switching it off when it doesn't within two minutes or `force`
/// asks. `force` also drops what a sleeping machine had running.
pub async fn stop(hub: &Arc<Hub>, id: &str, force: bool) -> Result<()> {
    if force {
        stop_waiting(hub, id)?;
    }
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    halt(hub, id, force).await
}

/// Lets whoever waits for a machine to shut down switch it off now.
fn stop_waiting(hub: &Hub, id: &str) -> Result<()> {
    if let Some(run) = hub.run(id)? {
        run.turn_off.send_replace(true);
    }
    Ok(())
}

/// Does what `stop` does, for whoever holds the machine's lock.
pub(super) async fn halt(hub: &Arc<Hub>, id: &str, force: bool) -> Result<()> {
    let Some(run) = hub.run(id)? else {
        if force && hub.state(id)? == State::Asleep {
            let folder = hub.paths.machine(id);
            forget_sleep(&folder)?;
            files::remove_file(&folder.join(THROWAWAY))?;
            hub.update(id, |entry| {
                entry.state = State::Off;
                entry.problem = None;
            })
            .await;
        }
        return Ok(());
    };
    hub.update(id, |entry| entry.state = State::Stopping).await;
    if !force && power_down(&run).await {
        return Ok(());
    }
    if run.quit().await.is_err() || !run.wait_exit(Duration::from_secs(15)).await {
        process::kill(&hub.bus, id).await?;
        run.wait_exit(Duration::from_secs(10)).await;
    }
    Ok(())
}

pub async fn restart(hub: &Arc<Hub>, id: &str) -> Result<()> {
    running(hub, id)?
        .qmp
        .call("system_reset", serde_json::json!({}))
        .await
        .map(drop)
}

pub async fn pause(hub: &Arc<Hub>, id: &str) -> Result<()> {
    running(hub, id)?.stop().await
}

pub async fn resume(hub: &Arc<Hub>, id: &str) -> Result<()> {
    running(hub, id)?.cont().await
}

pub async fn delete(hub: &Arc<Hub>, id: &str) -> Result<()> {
    stop_waiting(hub, id)?;
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    halt(hub, id, true).await?;
    files::remove(&hub.paths.machine(id))?;
    seamless::forget(hub, id);
    hub.remove(id);
    hub.thumbnails.forget(id);
    hub.removed(id).await;
    luft::tidy(hub);
    Ok(())
}
