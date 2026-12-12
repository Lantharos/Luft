//! Making machines and starting, stopping, pausing and deleting them.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result};
use luft_machines::types::{
    Change, Graphics, Kind, Limits, Memory, NewMachine, Origin, Preparing, State, Step,
};

use super::{DISK, Entry, Hub, SLEEP, SLEEP_READY, THROWAWAY};
use crate::config::{Config, new_id, now};
use crate::error::{invalid, not_now, unsupported};
use crate::files;
use crate::host::{self, Host};
use crate::luft::{self, templates};
use crate::memory;
use crate::qemu::args::{self, Keep, Launch, Memory as Backing};
use crate::qemu::run::{self, Run, Saving};
use crate::qemu::{self, process};
use crate::seamless;
use crate::windows;

const LEAST_MEMORY_MB: u32 = 1024;
const DEFAULT_DISK_GB: u32 = 64;
const SHUT_DOWN_WITHIN: Duration = Duration::from_secs(120);

fn checked_limits(limits: &Limits, host: &Host) -> Result<()> {
    if let Memory::Capped { mb } | Memory::Reserved { mb } = limits.memory
        && !(LEAST_MEMORY_MB..=host.memory_mb).contains(&mb)
    {
        return Err(invalid(format!(
            "A machine's memory can be limited to between 1 GB and {} GB.",
            host.memory_mb / 1024
        )));
    }
    if limits
        .processors
        .is_some_and(|processors| !(1..=host.processors).contains(&processors))
    {
        return Err(invalid(format!(
            "A machine's processors can be limited to between 1 and {}.",
            host.processors
        )));
    }
    Ok(())
}

fn checked(new: &NewMachine, host: &Host) -> Result<Kind> {
    checked_limits(&new.limits, host)?;
    let kind = new.kind.unwrap_or(Kind::Luft);
    if kind == Kind::Disc
        && new
            .disc
            .as_deref()
            .is_none_or(|disc| !Path::new(disc).is_file())
    {
        return Err(invalid("Choose a disc image to start the machine from."));
    }
    if kind == Kind::Windows
        && new
            .disc
            .as_deref()
            .is_some_and(|disc| !Path::new(disc).is_file())
    {
        return Err(invalid("That Windows disc image isn't there."));
    }
    Ok(kind)
}

fn no_graphics_card() -> anyhow::Error {
    unsupported("This computer has no graphics card a machine can use.")
}

fn default_name(hub: &Hub, kind: Kind, image: Option<&str>) -> String {
    let base = match (kind, image) {
        (Kind::Windows, _) => "Windows 11".to_owned(),
        (Kind::Disc, _) => "Machine".to_owned(),
        (Kind::Luft, Some("stable")) => "Luft".to_owned(),
        (Kind::Luft, Some("nightly") | None) => "Luft Nightly".to_owned(),
        (Kind::Luft, Some(_)) => "Luft Build".to_owned(),
    };
    let taken: Vec<String> = hub
        .ids()
        .iter()
        .filter_map(|id| hub.config(id).ok().map(|config| config.name))
        .collect();
    (1..)
        .map(|count| {
            if count == 1 {
                base.clone()
            } else {
                format!("{base} {count}")
            }
        })
        .find(|name| !taken.contains(name))
        .expect("some name is free")
}

/// Makes a machine. Disc machines are ready at once; a Luft machine is
/// prepared in the background, from its image to a warm template, and a
/// Windows machine downloads what it needs and installs itself.
pub async fn create(hub: &Arc<Hub>, new: NewMachine, origin: Origin) -> Result<String> {
    let kind = checked(&new, &hub.host)?;
    let graphics = new.graphics.unwrap_or_default();
    if graphics == Graphics::Accelerated && !hub.host.venus {
        return Err(no_graphics_card());
    }
    let id = new_id();
    let folder = hub.paths.machine(&id);
    files::drive_folder(&folder)?;
    let config = Config {
        name: new
            .name
            .filter(|name| !name.trim().is_empty())
            .map(|name| name.trim().to_owned())
            .unwrap_or_else(|| default_name(hub, kind, new.image.as_deref())),
        kind,
        image: (kind == Kind::Luft).then(|| new.image.unwrap_or_else(|| "nightly".to_owned())),
        disc: new.disc.filter(|_| kind != Kind::Luft),
        limits: new.limits,
        disk_gb: new
            .disk_gb
            .filter(|_| kind != Kind::Luft)
            .unwrap_or(DEFAULT_DISK_GB),
        graphics,
        fresh: new.fresh,
        origin,
        created: now(),
        base: None,
        template: None,
        pristine: false,
        account: (kind == Kind::Windows).then(windows::account),
        snapshots: Vec::new(),
        installing: kind == Kind::Windows,
        token: (kind == Kind::Windows).then(run::token),
        seamless: false,
    };
    config.save(&folder)?;
    if kind != Kind::Disc {
        hub.insert(id.clone(), Entry::new(config, State::Preparing));
        hub.changed(&id).await;
        if kind == Kind::Luft {
            tokio::spawn(luft::prepare(hub.clone(), id.clone()));
        } else {
            tokio::spawn(windows::prepare(hub.clone(), id.clone()));
        }
        return Ok(id);
    }
    let made = async {
        qemu::blank(&folder.join(DISK), config.disk_gb).await?;
        std::fs::copy(
            args::vars_template(&hub.host, &config),
            args::vars_file(&folder, &hub.host),
        )?;
        anyhow::Ok(())
    };
    if let Err(error) = made.await {
        let _ = files::remove(&folder);
        return Err(error);
    }
    hub.insert(id.clone(), Entry::new(config, State::Off));
    hub.changed(&id).await;
    Ok(id)
}

enum Plan {
    Wake(PathBuf),
    Template(String),
    Cold,
}

fn plan(hub: &Hub, folder: &Path, config: &Config) -> Plan {
    let sleep = folder.join(SLEEP);
    if sleep.exists() {
        return Plan::Wake(sleep);
    }
    match &config.template {
        Some(key) if (config.pristine || config.fresh) && templates::fits(hub, key, config) => {
            Plan::Template(key.clone())
        }
        _ => Plan::Cold,
    }
}

async fn wait_prepared(hub: &Hub, id: &str) -> Result<()> {
    let mut prepared = hub.with(id, |entry| entry.prepared.subscribe())?;
    prepared
        .wait_for(|prepared| *prepared)
        .await
        .map_err(|_| not_now("The machine was deleted while it was prepared"))?;
    Ok(())
}

/// Starts a machine: wakes it if it sleeps, starts it from its warm template
/// while it still is that template, and from cold otherwise.
pub async fn start(hub: &Arc<Hub>, id: &str) -> Result<()> {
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

async fn launch(hub: &Arc<Hub>, id: &str, config: &Config) -> Result<Arc<Run>> {
    let folder = hub.paths.machine(id);
    let dir = hub.paths.run(id);
    files::remove(&dir)?;
    std::fs::create_dir_all(&dir)?;
    let plan = plan(hub, &folder, config);
    let throwaway = folder.join(THROWAWAY);
    let disk = if config.fresh {
        if !matches!(plan, Plan::Wake(_)) || !throwaway.exists() {
            files::remove_file(&throwaway)?;
            qemu::overlay(&throwaway, &folder.join(DISK)).await?;
        }
        throwaway
    } else {
        folder.join(DISK)
    };
    let template_ram = match &plan {
        Plan::Template(key) => Some(templates::ram(hub, key)),
        _ => None,
    };
    let tpm = (config.kind == Kind::Windows).then(|| folder.join("tpm"));
    let medium = folder.join(windows::MEDIUM);
    let installing = config.installing && matches!(plan, Plan::Cold);
    let run = Run::launch(
        &hub.bus,
        id,
        Launch {
            id,
            config,
            host: &hub.host,
            run: &dir,
            disk: &disk,
            keep: if config.fresh {
                Keep::Throwaway
            } else {
                Keep::Kept
            },
            vars: &args::vars_file(&folder, &hub.host),
            tpm: tpm.as_deref(),
            memory: template_ram
                .as_deref()
                .map_or(Backing::Shared, Backing::Template),
            incoming: !matches!(plan, Plan::Cold),
            cid: 0,
            medium: installing.then_some(medium.as_path()),
            huge_pages: match config.limits.memory {
                Memory::Reserved { mb } => host::huge_pages_for(mb),
                _ => false,
            },
        },
        config.token.clone().unwrap_or_else(run::token),
    )
    .await?;
    if installing {
        tokio::spawn(windows::press_to_start(run.clone()));
    }
    let loaded = match &plan {
        Plan::Cold => Ok(()),
        Plan::Wake(sleep) => run.load(sleep, Saving::Everything).await,
        Plan::Template(key) => {
            run.load(&templates::state(hub, key), Saving::AllButTemplate)
                .await
        }
    };
    if let Err(error) = loaded {
        let _ = run.quit().await;
        return Err(error);
    }
    match &plan {
        Plan::Cold => {}
        Plan::Wake(sleep) => {
            if folder.join(SLEEP_READY).exists() {
                mark_ready(&run);
            }
            run.cont().await?;
            files::remove_file(sleep)?;
            files::remove_file(&folder.join(SLEEP_READY))?;
        }
        Plan::Template(_) => {
            mark_ready(&run);
            run.cont().await?;
            if config.pristine && !config.fresh {
                hub.save(id, |config| config.pristine = false)?;
            }
        }
    }
    if !matches!(plan, Plan::Cold) && *run.ready.borrow() {
        tokio::spawn(crate::guest::catch_up_clock(run.clone(), config.kind));
    }
    Ok(run)
}

fn mark_ready(run: &Run) {
    let _ = std::fs::write(run.dir.join("ready"), b"");
    run.ready.send_replace(true);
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
        exited(&hub, &id).await;
        run.settled.send_replace(true);
    });
}

async fn exited(hub: &Arc<Hub>, id: &str) {
    let folder = hub.paths.machine(id);
    let asleep = folder.join(SLEEP).exists();
    let fresh = hub.config(id).is_ok_and(|config| config.fresh);
    if fresh && !asleep {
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

/// Shuts a machine down as its power button would and waits until it's
/// off, switching it off when it doesn't within two minutes or `force` asks.
pub async fn stop(hub: &Arc<Hub>, id: &str, force: bool) -> Result<()> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let Some(run) = hub.run(id)? else {
        return Ok(());
    };
    hub.update(id, |entry| entry.state = State::Stopping).await;
    if !force
        && run
            .qmp
            .call("system_powerdown", serde_json::json!({}))
            .await
            .is_ok()
        && run.wait_exit(SHUT_DOWN_WITHIN).await
    {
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
    stop(hub, id, true).await?;
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    files::remove(&hub.paths.machine(id))?;
    seamless::forget(hub, id);
    hub.remove(id);
    hub.thumbnails.forget(id);
    hub.removed(id).await;
    Ok(())
}

pub async fn change(hub: &Arc<Hub>, id: &str, change: Change) -> Result<()> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let config = hub.config(id)?;
    let state = hub.state(id)?;
    if let Some(limits) = &change.limits {
        checked_limits(limits, &hub.host)?;
    }
    let hardware = change
        .limits
        .is_some_and(|limits| limits.memory != config.limits.memory)
        || change
            .graphics
            .is_some_and(|graphics| graphics != config.graphics)
        || change.disc.is_some();
    if change.seamless.is_some() && config.kind != Kind::Windows {
        return Err(unsupported("Only Windows apps open on your desktop."));
    }
    if hardware && state != State::Off {
        return Err(not_now(
            "Shut the machine down before changing its hardware.",
        ));
    }
    if config.kind == Kind::Windows
        && change
            .graphics
            .is_some_and(|graphics| graphics != config.graphics)
    {
        return Err(unsupported(
            "Windows gets accelerated graphics only when the machine is made.",
        ));
    }
    if change.graphics == Some(Graphics::Accelerated) && !hub.host.venus {
        return Err(no_graphics_card());
    }
    if let Some(disc) = change.disc.as_deref().filter(|disc| !disc.is_empty())
        && !Path::new(disc).is_file()
    {
        return Err(invalid("That disc image isn't there."));
    }
    hub.save(id, |config| {
        if let Some(name) = change
            .name
            .map(|name| name.trim().to_owned())
            .filter(|name| !name.is_empty())
        {
            config.name = name;
        }
        if let Some(limits) = change.limits {
            config.limits = limits;
        }
        if let Some(graphics) = change.graphics {
            config.graphics = graphics;
        }
        if let Some(fresh) = change.fresh {
            config.fresh = fresh;
        }
        if let Some(disc) = change.disc {
            config.disc = (!disc.is_empty()).then_some(disc);
        }
        if let Some(seamless) = change.seamless {
            config.seamless = seamless;
        }
    })
    .context("The change couldn't be kept")?;
    if let Some(limits) = change.limits
        && limits.processors != config.limits.processors
        && hub.run(id)?.is_some()
    {
        process::limit_processors(&hub.bus, id, limits.processors).await?;
    }
    hub.changed(id).await;
    if change.seamless.is_some() {
        seamless::sync(hub, id).await;
    }
    Ok(())
}

pub async fn take_over(hub: &Arc<Hub>, id: &str) -> Result<()> {
    hub.save(id, |config| config.origin = Origin::You)?;
    hub.update(id, |entry| entry.activity = None).await;
    Ok(())
}
