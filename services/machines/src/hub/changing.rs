//! Changing a machine's settings and whose it is.

use std::path::Path;
use std::sync::Arc;

use anyhow::{Context, Result};
use luft_machines::types::{Change, Graphics, Kind, Origin, State};

use super::Hub;
use super::creating::{checked_limits, no_graphics_card};
use crate::error::{invalid, not_now, unsupported};
use crate::qemu::process;
use crate::seamless;

pub async fn change(hub: &Arc<Hub>, id: &str, change: Change) -> Result<()> {
    let lock = hub.lock(id)?;
    let _held = lock.lock().await;
    let config = hub.config(id)?;
    let state = hub.state(id)?;
    if let Some(limits) = &change.limits {
        checked_limits(limits, &hub.host)?;
    }
    let while_off = change
        .limits
        .is_some_and(|limits| limits.memory != config.limits.memory)
        || change
            .graphics
            .is_some_and(|graphics| graphics != config.graphics)
        || change.fresh.is_some_and(|fresh| fresh != config.fresh)
        || change.disc.is_some();
    if change.seamless.is_some() && config.kind != Kind::Windows {
        return Err(unsupported("Only Windows apps open on your desktop."));
    }
    if while_off && state != State::Off {
        return Err(not_now("Shut the machine down before changing this."));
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
