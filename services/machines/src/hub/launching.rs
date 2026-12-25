//! Starting a machine's QEMU: from the memory it went to sleep with, from
//! its warm template while its drive still is the template's, or from cold.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use anyhow::Result;
use luft_machines::types::Kind;

use super::saving::forget_sleep;
use super::{DISK, Hub, SLEEP, SLEEP_READY, SLEEP_SETUP, THROWAWAY};
use crate::config::Config;
use crate::files;
use crate::guest;
use crate::host;
use crate::luft::templates;
use crate::qemu;
use crate::qemu::args::{self, Launch, Memory as Backing};
use crate::qemu::process;
use crate::qemu::run::{self, Run, Saving};
use crate::qemu::setup::{Keep, Setup};
use crate::windows;

#[derive(PartialEq, Eq)]
enum Start {
    Wake,
    Template(String),
    Cold,
}

fn plan(hub: &Hub, folder: &Path, config: &Config) -> Result<(Start, Setup)> {
    if folder.join(SLEEP).exists() {
        return Ok((Start::Wake, Setup::load(&folder.join(SLEEP_SETUP))?));
    }
    let setup = Setup::new(config, &hub.host);
    let template = config.template.as_ref().filter(|_| config.pristine);
    Ok(
        match template.and_then(|key| Some((key, templates::fitting(hub, key, &setup)?))) {
            Some((key, setup)) => (Start::Template(key.clone()), setup),
            None => (Start::Cold, setup),
        },
    )
}

/// The drive a run writes to. A kept one stops being the template's before
/// anything can change it, so no later start loads the template's memory on it.
async fn drive(hub: &Hub, id: &str, start: &Start, keep: Keep) -> Result<PathBuf> {
    let folder = hub.paths.machine(id);
    let disk = folder.join(DISK);
    if keep == Keep::Kept {
        if hub.config(id)?.pristine {
            hub.save(id, |config| config.pristine = false)?;
            files::sync(&folder)?;
        }
        return Ok(disk);
    }
    let throwaway = folder.join(THROWAWAY);
    if *start != Start::Wake || !throwaway.exists() {
        files::remove_file(&throwaway)?;
        qemu::overlay(&throwaway, &disk).await?;
    }
    Ok(throwaway)
}

async fn resume(hub: &Hub, folder: &Path, start: &Start, run: &Run) -> Result<()> {
    match start {
        Start::Cold => return Ok(()),
        Start::Wake => {
            run.load(&folder.join(SLEEP), Saving::Everything).await?;
            if folder.join(SLEEP_READY).exists() {
                run.mark_ready();
            }
            forget_sleep(folder)?;
        }
        Start::Template(key) => {
            run.load(&templates::state(hub, key), Saving::AllButTemplate)
                .await?;
            run.mark_ready();
        }
    }
    run.cont().await
}

pub async fn launch(hub: &Arc<Hub>, id: &str, config: &Config) -> Result<Arc<Run>> {
    let folder = hub.paths.machine(id);
    let dir = hub.paths.run(id);
    files::remove(&dir)?;
    std::fs::create_dir_all(&dir)?;
    let (start, setup) = plan(hub, &folder, config)?;
    let disk = drive(hub, id, &start, setup.keep).await?;
    let template_ram = match &start {
        Start::Template(key) => Some(templates::ram(hub, key)),
        _ => None,
    };
    let tpm = (config.kind == Kind::Windows).then(|| folder.join("tpm"));
    let medium = config.installing.then(|| folder.join(windows::MEDIUM));
    let launched = async {
        let run = Run::launch(
            &hub.bus,
            id,
            Launch {
                id,
                config,
                setup: &setup,
                host: &hub.host,
                run: &dir,
                disk: &disk,
                vars: &args::vars_file(&folder, &hub.host),
                tpm: tpm.as_deref(),
                memory: template_ram
                    .as_deref()
                    .map_or(Backing::Shared, Backing::Template),
                incoming: start != Start::Cold,
                cid: 0,
                medium: medium.as_deref(),
                huge_pages: setup.reserved && host::huge_pages_for(setup.memory_mb),
            },
            config.token.clone().unwrap_or_else(run::token),
        )
        .await?;
        if let Err(error) = resume(hub, &folder, &start, &run).await {
            if run.quit().await.is_err() || *run.alive.borrow() {
                let _ = process::kill(&hub.bus, id).await;
            }
            let _ = process::gone(&hub.bus, id).await;
            return Err(error);
        }
        Ok(run)
    }
    .await;
    if launched.is_err() && matches!(start, Start::Template(_)) {
        hub.save(id, |config| config.pristine = false)?;
    }
    let run = launched?;
    if config.installing && start == Start::Cold {
        tokio::spawn(windows::press_to_start(run.clone()));
    }
    if *run.ready.borrow() {
        tokio::spawn(guest::catch_up_clock(run.clone(), config.kind));
    }
    Ok(run)
}
