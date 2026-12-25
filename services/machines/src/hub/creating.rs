//! Making machines.

use std::path::Path;
use std::sync::Arc;

use anyhow::Result;
use luft_machines::types::{Graphics, Kind, Limits, Memory, NewMachine, Origin, State};

use super::{DISK, Entry, Hub};
use crate::config::{Config, new_id, now};
use crate::error::{invalid, unsupported};
use crate::files;
use crate::host::Host;
use crate::luft;
use crate::qemu::{self, args, run};
use crate::windows;

const LEAST_MEMORY_MB: u32 = 1024;
const DEFAULT_DISK_GB: u32 = 64;

pub fn checked_limits(limits: &Limits, host: &Host) -> Result<()> {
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

pub fn no_graphics_card() -> anyhow::Error {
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

/// Gets a Luft or Windows machine's drive ready in the background.
pub fn prepare(hub: &Arc<Hub>, id: &str, kind: Kind) {
    if kind == Kind::Windows {
        tokio::spawn(windows::prepare(hub.clone(), id.to_owned()));
    } else {
        tokio::spawn(luft::prepare(hub.clone(), id.to_owned()));
    }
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
        prepare(hub, &id, kind);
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
