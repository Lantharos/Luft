//! Making, changing, starting and stopping machines and their snapshots.

use luft_machines::types::{Action, Change, NewMachine, Origin};
use zbus::Connection;
use zbus::message::Header;

use super::caller;
use super::machines::{Machines, json, parse};
use crate::error::{Error, invalid};
use crate::hub::{changing, creating, lifecycle, saving};

pub(super) async fn machines(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
) -> Result<String, Error> {
    let _held = service.idle.hold();
    caller::of(connection, header).await?;
    let machines: Vec<_> = service
        .hub
        .ids()
        .iter()
        .filter_map(|id| service.hub.view(id).ok())
        .collect();
    Ok(json(&machines))
}

pub(super) async fn machine(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<String, Error> {
    let _held = service.idle.hold();
    caller::of(connection, header).await?;
    Ok(json(&service.hub.view(&id)?))
}

pub(super) async fn create(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    machine: String,
) -> Result<String, Error> {
    let _held = service.idle.hold();
    let caller = caller::of(connection, header).await?;
    let mut new: NewMachine = parse(&machine)?;
    let origin = caller.origin(new.agent.take());
    Ok(creating::create(&service.hub, new, origin).await?)
}

pub(super) async fn change(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    change: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Change, "")
        .await?;
    Ok(changing::change(&service.hub, &id, parse::<Change>(&change)?).await?)
}

pub(super) async fn start(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    caller::of(connection, header).await?;
    Ok(lifecycle::start(&service.hub, &id).await?)
}

pub(super) async fn stop(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    force: bool,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Stop, "")
        .await?;
    Ok(lifecycle::stop(&service.hub, &id, force).await?)
}

pub(super) async fn restart(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Stop, "")
        .await?;
    Ok(lifecycle::restart(&service.hub, &id).await?)
}

pub(super) async fn pause(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Stop, "")
        .await?;
    Ok(lifecycle::pause(&service.hub, &id).await?)
}

pub(super) async fn resume(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    caller::of(connection, header).await?;
    Ok(lifecycle::resume(&service.hub, &id).await?)
}

pub(super) async fn sleep(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Stop, "")
        .await?;
    Ok(saving::sleep(&service.hub, &id).await?)
}

pub(super) async fn delete(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Delete, "")
        .await?;
    Ok(lifecycle::delete(&service.hub, &id).await?)
}

pub(super) async fn fork(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    snapshot: Option<String>,
    name: String,
) -> Result<String, Error> {
    let _held = service.idle.hold();
    let caller = service
        .allowed(connection, header, &id, Action::Copy, "")
        .await?;
    let origin = match (caller.is_trusted(), service.hub.config(&id)?.origin) {
        (true, _) => Origin::You,
        (false, agent @ Origin::Agent { .. }) => agent,
        (false, Origin::You) => caller.origin(None),
    };
    Ok(saving::fork(&service.hub, &id, snapshot.as_deref(), &name, origin).await?)
}

pub(super) async fn take_over(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    if !caller::of(connection, header).await?.is_trusted() {
        return Err(Error::NotAuthorized(
            "Only Terrarium can take a machine over.".to_owned(),
        ));
    }
    Ok(changing::take_over(&service.hub, &id).await?)
}

pub(super) async fn snapshot(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    name: String,
) -> Result<String, Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Change, "")
        .await?;
    Ok(saving::snapshot(&service.hub, &id, &name).await?)
}

pub(super) async fn restore(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    snapshot: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Restore, "")
        .await?;
    Ok(saving::restore(&service.hub, &id, &snapshot).await?)
}

pub(super) async fn delete_snapshot(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    snapshot: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Delete, "")
        .await?;
    Ok(saving::delete_snapshot(&service.hub, &id, &snapshot).await?)
}

pub(super) async fn snapshot_picture(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    snapshot: String,
    picture: &str,
) -> Result<Vec<u8>, Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    Ok(saving::snapshot_picture(
        &service.hub,
        &id,
        &snapshot,
        picture,
    )?)
}

pub(super) async fn grant(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    caller: String,
    id: String,
    action: String,
    detail: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    if !caller::is_desktop(connection, header).await {
        return Err(Error::NotAuthorized(
            "Only the desktop can approve what an agent does.".to_owned(),
        ));
    }
    let action = Action::from_name(&action).ok_or_else(|| invalid("There's no such action."))?;
    service.hub.config(&id)?;
    service.hub.grants.allow(&caller, &id, action, &detail);
    Ok(())
}
