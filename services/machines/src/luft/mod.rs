//! Luft machines, made from a Luft image: installed once per image, warmed
//! into a template once per image and hardware, then made in an instant.

pub mod image;
pub mod install;
pub mod templates;

use std::sync::Arc;

use anyhow::Result;
use luft_machines::types::{Graphics, Preparing, State, Step};

use crate::files;
use crate::hub::{DISK, Hub};
use crate::qemu;
use crate::qemu::args::vars_file;

fn step(hub: &Arc<Hub>, id: &str, step: Step, fraction: Option<f64>) {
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
    let template = if config.graphics == Graphics::Standard {
        step(hub, id, Step::Warming, None);
        templates::ensure(hub, &base, config.memory_mb, config.cpus).await?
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
        config.pristine = template.is_some();
        config.template = template;
        config.account = Some(base.account);
    })
}

/// Gets a Luft machine ready to start, and says how far along it is.
pub async fn prepare(hub: Arc<Hub>, id: String) {
    let outcome = prepared(&hub, &id).await;
    hub.update(&id, |entry| {
        entry.state = State::Off;
        entry.preparing = None;
        entry.problem = outcome.err().map(|error| format!("{error:#}"));
        entry.prepared.send_replace(true);
    })
    .await;
}
