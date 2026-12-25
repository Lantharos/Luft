//! Warm templates: a Luft machine booted once to its desktop and saved as it
//! runs. Machines made from one start where it was saved, mapping its memory
//! privately and growing their drive from its own, so they're up in seconds.

use std::path::PathBuf;
use std::time::Duration;

use anyhow::{Result, bail};
use luft_machines::types::{Command, Graphics, Kind, Limits, Memory as Limit, Origin};

use super::install::{self, Base};
use crate::config::{Config, now};
use crate::files;
use crate::guest;
use crate::hub::Hub;
use crate::qemu;
use crate::qemu::args::{Launch, Memory, vars_file};
use crate::qemu::run::{Run, Saving};
use crate::qemu::setup::Setup;

const DESCRIBED: &str = "template.toml";
const READY_WITHIN: Duration = Duration::from_secs(300);

fn folder(hub: &Hub, key: &str) -> PathBuf {
    hub.paths.templates().join(key)
}

/// Removes every template warmed from an installed image.
pub fn forget(hub: &Hub, base: &str) -> Result<()> {
    let Ok(folders) = std::fs::read_dir(hub.paths.templates()) else {
        return Ok(());
    };
    for folder in folders {
        let folder = folder?.path();
        if folder
            .file_name()
            .is_some_and(|name| name.to_string_lossy().starts_with(&format!("{base}-")))
        {
            files::remove(&folder)?;
        }
    }
    Ok(())
}

pub fn ram(hub: &Hub, key: &str) -> PathBuf {
    folder(hub, key).join("ram")
}

pub fn state(hub: &Hub, key: &str) -> PathBuf {
    folder(hub, key).join("state")
}

pub fn disk(hub: &Hub, key: &str) -> PathBuf {
    folder(hub, key).join("disk.qcow2")
}

pub fn vars(hub: &Hub, key: &str) -> PathBuf {
    vars_file(&folder(hub, key), &hub.host)
}

/// What a machine that would start with `setup` starts with from the
/// template, if it has the hardware the template was saved on. The version of
/// QEMU's machine is the template's, whichever new machines get by now.
pub fn fitting(hub: &Hub, key: &str, setup: &Setup) -> Option<Setup> {
    let saved = Setup::load(&folder(hub, key).join(DESCRIBED)).ok()?;
    let fitting = Setup {
        machine: saved.machine.clone(),
        ..setup.clone()
    };
    let same = Setup {
        keep: setup.keep,
        ..saved
    };
    (same == fitting).then_some(fitting)
}

/// Waits until the person's session is signed in and has settled, so the
/// template saves a desktop rather than a login screen. Images that don't
/// sign in by themselves are saved at their login screen.
async fn settle(run: &Run, user: &str) {
    let wait = format!(
        "for _ in $(seq 240); do [ \"$(loginctl show-user {user} -p State --value 2>/dev/null)\" = active ] && exec sleep 5; sleep 0.25; done; exit 1"
    );
    let _ = guest::quietly(
        run,
        Command {
            argv: vec!["sh".to_owned(), "-c".to_owned(), wait],
            ..Command::default()
        },
    )
    .await;
}

async fn capture(
    hub: &Hub,
    base: &Base,
    key: &str,
    work: &std::path::Path,
    config: &Config,
    setup: &Setup,
) -> Result<bool> {
    let dir = hub.paths.run(&format!("template-{key}"));
    files::remove(&dir)?;
    std::fs::create_dir_all(&dir)?;
    let ram = work.join("ram");
    let run = Run::launch(
        &hub.bus,
        &format!("template-{key}"),
        Launch {
            id: &format!("template-{key}"),
            config,
            setup,
            host: &hub.host,
            run: &dir,
            disk: &work.join("disk.qcow2"),
            vars: &vars_file(work, &hub.host),
            tpm: None,
            memory: Memory::Capture(&ram),
            incoming: false,
            cid: 0,
            medium: None,
            huge_pages: false,
        },
        crate::qemu::run::token(),
    )
    .await?;
    let captured = async {
        if tokio::time::timeout(READY_WITHIN, run.wait_ready())
            .await
            .is_err()
        {
            return Ok(false);
        }
        settle(&run, &base.account.user).await;
        run.stop().await?;
        run.save(&work.join("state"), Saving::AllButTemplate)
            .await?;
        anyhow::Ok(true)
    }
    .await;
    run.quit().await?;
    files::remove(&dir)?;
    captured
}

/// The template machines of this image and hardware start from, made now
/// unless it exists. `None` when the image has no guest agent to say it
/// started, so its machines start from cold.
pub async fn ensure(hub: &Hub, base: &Base, memory_mb: u32) -> Result<Option<String>> {
    let cpus = hub.host.processors;
    let machine = &hub.host.machine;
    let key = format!("{}-{memory_mb}m-{cpus}c-{machine}", base.key);
    let building = hub.building(&format!("template-{key}"));
    let _held = building.lock().await;
    if folder(hub, &key).join(DESCRIBED).exists() {
        return Ok(Some(key));
    }
    let work = hub.paths.templates().join(format!("{key}.partial"));
    files::remove(&work)?;
    files::drive_folder(&work)?;
    let config = Config {
        name: key.clone(),
        kind: Kind::Luft,
        image: Some(base.image.clone()),
        disc: None,
        limits: Limits {
            memory: Limit::Capped { mb: memory_mb },
            processors: None,
        },
        disk_gb: 64,
        graphics: Graphics::Standard,
        fresh: false,
        origin: Origin::You,
        created: now(),
        base: None,
        template: None,
        pristine: false,
        account: None,
        snapshots: Vec::new(),
        installing: false,
        token: None,
        seamless: false,
    };
    let setup = Setup::new(&config, &hub.host);
    let made = async {
        qemu::overlay(&work.join("disk.qcow2"), &install::disk(hub, &base.key)).await?;
        files::clone(&install::vars(hub, &base.key), &vars_file(&work, &hub.host))?;
        if !capture(hub, base, &key, &work, &config, &setup).await? {
            return Ok(false);
        }
        setup.save(&work.join(DESCRIBED))?;
        std::fs::rename(&work, folder(hub, &key))?;
        anyhow::Ok(true)
    }
    .await;
    match made {
        Ok(true) => Ok(Some(key)),
        Ok(false) => {
            files::remove(&work)?;
            Ok(None)
        }
        Err(error) => {
            files::remove(&work)?;
            bail!("The warm template couldn't be made: {error:#}")
        }
    }
}
