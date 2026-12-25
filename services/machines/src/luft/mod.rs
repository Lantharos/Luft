//! Luft machines, made from a Luft image: installed once per image, warmed
//! into a template once per image and hardware, then made in an instant.

pub mod image;
pub mod install;
mod sign_in;
pub mod templates;

use std::sync::Arc;

use anyhow::Result;
use luft_machines::types::{Graphics, Kind, Memory, Preparing, State, Step};

use crate::config::Config;
use crate::files;
use crate::hub::{DISK, Hub};
use crate::qemu;
use crate::qemu::args::vars_file;

pub(crate) fn step(hub: &Arc<Hub>, id: &str, step: Step, fraction: Option<f64>) {
    if hub
        .with(id, |entry| {
            entry.preparing = Some(Preparing { step, fraction })
        })
        .is_ok()
    {
        let hub = hub.clone();
        let id = id.to_owned();
        tokio::spawn(async move { hub.changed(&id).await });
    }
}

async fn prepared(hub: &Arc<Hub>, id: &str) -> Result<()> {
    let config = hub.config(id)?;
    step(hub, id, Step::Downloading, None);
    let image = image::fetch(image::reference(config.image.as_deref())).await?;
    step(hub, id, Step::Installing, Some(0.0));
    let base = install::base(hub, &image, |fraction| {
        step(hub, id, Step::Installing, Some(fraction));
    })
    .await?;
    let template = if config.graphics == Graphics::Standard
        && !matches!(config.limits.memory, Memory::Reserved { .. })
    {
        step(hub, id, Step::Warming, None);
        templates::ensure(hub, &base, config.memory_mb(&hub.host)).await?
    } else {
        None
    };
    let folder = hub.paths.machine(id);
    let (backing, vars) = match &template {
        Some(key) => (templates::disk(hub, key), templates::vars(hub, key)),
        None => (install::disk(hub, &base.key), install::vars(hub, &base.key)),
    };
    files::clone(&vars, &vars_file(&folder, &hub.host))?;
    qemu::overlay(&folder.join(DISK), &backing).await?;
    let image = base.image.clone();
    let key = base.key.clone();
    hub.save(id, |config| {
        config.base = Some(base.key);
        config.pristine = template.is_some();
        config.template = template;
        config.account = Some(base.account);
    })?;
    forget_older(hub, &image, &key)
}

/// Removes what earlier versions of an image were installed and warmed
/// into, once no machine grows from them anymore.
fn forget_older(hub: &Hub, image: &str, current: &str) -> Result<()> {
    let used: Vec<String> = hub
        .ids()
        .iter()
        .filter_map(|id| hub.config(id).ok()?.base)
        .collect();
    if !hub.knows_every_machine()? {
        return Ok(());
    }
    for older in install::installed(hub)? {
        if older.image != image || older.key == current || used.contains(&older.key) {
            continue;
        }
        templates::forget(hub, &older.key)?;
        files::remove(&hub.paths.bases().join(&older.key))?;
    }
    Ok(())
}

/// Removes the templates no machine grows from, and once no Luft machine is
/// left the installed images too. Waits for another time while one is being
/// prepared.
pub fn tidy(hub: &Hub) -> Result<()> {
    let Ok(_nothing_prepared) = hub.preparations.try_write() else {
        return Ok(());
    };
    if !hub.knows_every_machine()? {
        return Ok(());
    }
    let configs: Vec<Config> = hub
        .ids()
        .iter()
        .filter_map(|id| hub.config(id).ok())
        .collect();
    if configs.iter().all(|config| config.kind != Kind::Luft) {
        files::remove(&hub.paths.templates())?;
        return files::remove(&hub.paths.bases());
    }
    let used: Vec<String> = configs
        .into_iter()
        .filter_map(|config| config.template)
        .collect();
    templates::remove_unused(hub, &used)
}

/// Gets a Luft machine ready to start, and says how far along it is.
pub async fn prepare(hub: Arc<Hub>, id: String) {
    let preparing = hub.preparations.read().await;
    let outcome = prepared(&hub, &id).await;
    drop(preparing);
    let deleted = hub.config(&id).is_err();
    hub.update(&id, |entry| {
        entry.state = State::Off;
        entry.preparing = None;
        entry.problem = outcome.err().map(|error| format!("{error:#}"));
        entry.prepared.send_replace(true);
    })
    .await;
    if deleted && let Err(error) = tidy(&hub) {
        eprintln!("Couldn't remove what {id} was made from: {error:#}");
    }
}
