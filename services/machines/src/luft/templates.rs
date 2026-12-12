//! Warm templates: a Luft machine booted once to its desktop and saved as it
//! runs. Machines made from one start where it was saved, mapping its memory
//! privately and growing their drive from its own, so they're up in seconds.

use std::path::PathBuf;
use std::time::Duration;

use anyhow::{Result, bail};
use luft_machines::types::{Command, Graphics, Kind, Limits, Memory as Limit, Origin};
use serde::{Deserialize, Serialize};

use super::install::{self, Base};
use crate::config::{Config, now, write_atomically};
use crate::files;
use crate::guest;
use crate::hub::Hub;
use crate::qemu;
use crate::qemu::args::{Keep, Launch, Memory, vars_file};
use crate::qemu::run::{Run, Saving};

const DESCRIBED: &str = "template.toml";
const READY_WITHIN: Duration = Duration::from_secs(300);

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
struct Template {
    base: String,
    memory_mb: u32,
    cpus: u32,
    created: i64,
}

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

/// Whether a machine can start from the template: it has to have exactly
/// the hardware the template was saved with.
pub fn fits(hub: &Hub, key: &str, config: &Config) -> bool {
    let Ok(text) = std::fs::read_to_string(folder(hub, key).join(DESCRIBED)) else {
        return false;
    };
    toml::from_str::<Template>(&text).is_ok_and(|template| {
        template.memory_mb == config.memory_mb(&hub.host)
            && template.cpus == hub.host.processors
            && config.graphics == Graphics::Standard
            && !matches!(config.limits.memory, Limit::Reserved { .. })
    })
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
            host: &hub.host,
            run: &dir,
            disk: &work.join("disk.qcow2"),
            keep: Keep::Kept,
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
    let key = format!("{}-{memory_mb}m-{cpus}c", base.key);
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
    let made = async {
        qemu::overlay(&work.join("disk.qcow2"), &install::disk(hub, &base.key)).await?;
        files::clone(&install::vars(hub, &base.key), &vars_file(&work, &hub.host))?;
        if !capture(hub, base, &key, &work, &config).await? {
            return Ok(false);
        }
        let template = Template {
            base: base.key.clone(),
            memory_mb,
            cpus,
            created: now(),
        };
        write_atomically(
            &work.join(DESCRIBED),
            toml::to_string(&template)?.as_bytes(),
        )?;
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
