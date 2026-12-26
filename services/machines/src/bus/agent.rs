//! What goes through a machine's guest agent: commands, files, Windows
//! apps and windows.

use std::os::fd::OwnedFd;

use luft_machines::input;
use luft_machines::types::{Action, Command, Kind};
use zbus::message::Header;
use zbus::{Connection, OwnedFd as BusFd};

use super::caller;
use super::machines::{Machines, file, json, parse};
use crate::error::{Error, not_now, unsupported};
use crate::guest;
use crate::hub::lifecycle;
use crate::qemu::args;

#[allow(clippy::too_many_arguments)]
pub(super) async fn run(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    command: String,
    stdin: BusFd,
    stdout: BusFd,
    stderr: BusFd,
) -> Result<i32, Error> {
    let _held = service.idle.hold();
    let command: Command = parse(&command)?;
    let detail = command.detail(input::gives(&stdin).map_err(anyhow::Error::from)?);
    service
        .allowed(connection, header, &id, Action::Run, &detail)
        .await?;
    let run = service.running(&id)?;
    let line = command.line();
    let work = guest::run(&run, command, file(stdin), file(stdout), file(stderr));
    Ok(service.activity(&id, line, work).await?)
}

pub(super) async fn copy_in(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    source: BusFd,
    path: String,
    mode: u32,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Write, &path)
        .await?;
    let run = service.running(&id)?;
    Ok(guest::copy_in(&run, file(source), path, mode).await?)
}

pub(super) async fn copy_out(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    path: String,
    target: BusFd,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Read, &path)
        .await?;
    let run = service.running(&id)?;
    Ok(guest::copy_out(&run, path, file(target)).await?)
}

pub(super) async fn wait_ready(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(), Error> {
    caller::of(connection, header).await?;
    if service.hub.config(&id)?.kind == Kind::Disc {
        return Err(
            unsupported("A machine started from a disc has no guest agent to wait for.").into(),
        );
    }
    Ok(service.running(&id)?.wait_ready().await?)
}

pub(super) async fn apps(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<String, Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    Ok(json(&guest::apps(&*service.running(&id)?).await?))
}

/// Opens an app, starting or waking the machine first when it's off or asleep.
pub(super) async fn launch(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    app: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Open, &app)
        .await?;
    if service.hub.run(&id)?.is_none() {
        lifecycle::start(&service.hub, &id).await?;
    }
    let run = service.running(&id)?;
    run.wait_ready().await?;
    Ok(guest::launch(&run, app).await?)
}

/// The helper's connection to a Windows machine's seamless windows, and
/// the memory they're drawn in.
pub(super) async fn open_seamless(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(BusFd, BusFd), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    if !service.hub.config(&id)?.seamless {
        return Err(not_now("This machine's apps don't open on the desktop.").into());
    }
    let run = service.running(&id)?;
    let memory = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(run.dir.join(args::SHARED_MEMORY))
        .map_err(anyhow::Error::from)?;
    let stream = guest::seamless(&run).await?;
    Ok((BusFd::from(stream), BusFd::from(OwnedFd::from(memory))))
}

pub(super) async fn watch_windows(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    target: BusFd,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    Ok(guest::windows(&*service.running(&id)?, file(target)).await?)
}

pub(super) async fn set_activity(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    activity: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    let activity = Some(activity.trim().to_owned()).filter(|activity| !activity.is_empty());
    service
        .hub
        .update(&id, |entry| entry.activity = activity)
        .await;
    Ok(())
}
