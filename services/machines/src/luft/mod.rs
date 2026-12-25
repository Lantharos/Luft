//! Luft machines, made from a Luft image: installed once per image, warmed
//! into a template once per image and hardware, then made in an instant.

pub mod image;
pub mod install;
mod sign_in;
pub mod templates;

use std::sync::Arc;

use anyhow::Result;
use luft_machines::types::{Graphics, Kind, Memory, Preparing, State, Step};
use tokio::sync::RwLockWriteGuard;

use crate::config::Config;
use crate::files;
use crate::hub::{DISK, Hub};
use crate::qemu;
use crate::qemu::args::vars_file;
use install::Base;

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

/// The image installed on a drive to grow machines from, as new as the
/// registry has it. One machine at a time, since a newer download takes the
/// place of the one an earlier machine still installs.
async fn installed(hub: &Arc<Hub>, id: &str, image: Option<&str>) -> Result<Base> {
    let reference = image::reference(image);
    let installing = hub.building(&format!("image-{reference}"));
    let _held = installing.lock().await;
    let image = image::fetch(reference).await?;
    step(hub, id, Step::Installing, Some(0.0));
    install::base(hub, &image, |fraction| {
        step(hub, id, Step::Installing, Some(fraction));
    })
    .await
}

async fn prepared(hub: &Arc<Hub>, id: &str) -> Result<Base> {
    let config = hub.config(id)?;
    step(hub, id, Step::Downloading, None);
    let base = installed(hub, id, config.image.as_deref()).await?;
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
    hub.save(id, |config| {
        config.base = Some(base.key.clone());
        config.pristine = template.is_some();
        config.template = template;
        config.account = Some(base.account.clone());
    })?;
    Ok(base)
}

/// Held while what no machine uses is removed. `None` while one is being
/// prepared or couldn't be read, since what those use isn't known.
fn removing(hub: &Hub) -> Result<Option<RwLockWriteGuard<'_, ()>>> {
    let Ok(held) = hub.preparations.try_write() else {
        return Ok(None);
    };
    Ok(hub.knows_every_machine()?.then_some(held))
}

fn configs(hub: &Hub) -> Vec<Config> {
    hub.ids()
        .iter()
        .filter_map(|id| hub.config(id).ok())
        .collect()
}

/// Removes what earlier versions of an image were installed and warmed
/// into, once no machine grows from them anymore.
fn forget_older(hub: &Hub, current: &Base) -> Result<()> {
    let Some(_held) = removing(hub)? else {
        return Ok(());
    };
    let used: Vec<String> = configs(hub)
        .into_iter()
        .filter_map(|config| config.base)
        .collect();
    for older in install::installed(hub)? {
        if older.image != current.image || older.key == current.key || used.contains(&older.key) {
            continue;
        }
        templates::forget(hub, &older.key)?;
        files::remove(&hub.paths.bases().join(&older.key))?;
    }
    Ok(())
}

fn remove_unused(hub: &Hub) -> Result<()> {
    let Some(_held) = removing(hub)? else {
        return Ok(());
    };
    let configs = configs(hub);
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

/// Removes the templates no machine grows from, and once no Luft machine is
/// left the installed images too.
pub fn tidy(hub: &Hub) {
    if let Err(error) = remove_unused(hub) {
        eprintln!("Couldn't remove what no machine uses anymore: {error:#}");
    }
}

/// Gets a Luft machine ready to start, and says how far along it is.
pub async fn prepare(hub: Arc<Hub>, id: String) {
    let preparing = hub.preparations.read().await;
    let outcome = prepared(&hub, &id).await;
    drop(preparing);
    let deleted = hub.config(&id).is_err();
    let (base, problem) = match outcome {
        Ok(base) => (Some(base), None),
        Err(error) => (None, Some(format!("{error:#}"))),
    };
    hub.update(&id, |entry| {
        entry.state = State::Off;
        entry.preparing = None;
        entry.problem = problem;
        entry.prepared.send_replace(true);
    })
    .await;
    if deleted {
        tidy(&hub);
    } else if let Some(base) = base
        && let Err(error) = forget_older(&hub, &base)
    {
        eprintln!("Couldn't remove what earlier versions of an image left: {error:#}");
    }
}
