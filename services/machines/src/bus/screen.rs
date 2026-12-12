//! A machine's screen: its display for apps, pictures of it, and keys and
//! clicks an agent sends.

use luft_machines::types::{Action, Button};
use zbus::message::Header;
use zbus::{Connection, OwnedFd as BusFd};

use super::caller;
use super::machines::{Machines, parse};
use crate::error::{Error, invalid};
use crate::hub::thumbnails;
use crate::qemu::input;

pub(super) async fn open_display(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<BusFd, Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    Ok(BusFd::from(service.running(&id)?.open_display().await?))
}

pub(super) async fn watch(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    caller::of(connection, header).await?;
    let sender = header.sender().map(ToString::to_string).unwrap_or_default();
    Ok(thumbnails::watch(&service.hub, sender).await?)
}

pub(super) async fn unwatch(service: &Machines, header: &Header<'_>) {
    let sender = header.sender().map(ToString::to_string).unwrap_or_default();
    service.hub.thumbnails.unwatch(&sender);
    service.hub.quiet.notify_waiters();
}

pub(super) async fn thumbnail(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<Vec<u8>, Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    Ok(service
        .hub
        .thumbnails
        .get(&service.hub, &id)
        .unwrap_or_default())
}

pub(super) async fn screenshot(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
) -> Result<Vec<u8>, Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    Ok(service.running(&id)?.screenshot().await?)
}

pub(super) async fn type_text(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    text: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    let run = service.running(&id)?;
    for batch in input::typing(&text) {
        run.input(batch).await?;
    }
    Ok(())
}

pub(super) async fn press(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    keys: Vec<String>,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    let codes = keys
        .iter()
        .map(|key| {
            input::named(key).ok_or_else(|| invalid(format!("There's no key called {key}.")))
        })
        .collect::<anyhow::Result<Vec<String>>>()?;
    let run = service.running(&id)?;
    let (down, up) = input::chord(&codes);
    run.input(down).await?;
    run.input(up).await?;
    Ok(())
}

pub(super) async fn click(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    x: u32,
    y: u32,
    button: String,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    let button: Button = parse(&format!("\"{button}\""))?;
    let name = match button {
        Button::Left => "left",
        Button::Middle => "middle",
        Button::Right => "right",
    };
    let run = service.running(&id)?;
    let screen = run.screen().await?;
    let mut events = input::pointer(x, y, screen.width, screen.height);
    events.push(input::button(name, true));
    run.input(events).await?;
    run.input(vec![input::button(name, false)]).await?;
    Ok(())
}

pub(super) async fn move_pointer(
    service: &Machines,
    connection: &Connection,
    header: &Header<'_>,
    id: String,
    x: u32,
    y: u32,
) -> Result<(), Error> {
    let _held = service.idle.hold();
    service
        .allowed(connection, header, &id, Action::Drive, "")
        .await?;
    let run = service.running(&id)?;
    let screen = run.screen().await?;
    Ok(run
        .input(input::pointer(x, y, screen.width, screen.height))
        .await?)
}
