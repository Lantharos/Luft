mod alerts;
mod bus;
mod hub;
mod ics;
mod model;
mod paths;
mod sources;
mod store;
mod sync;
#[cfg(test)]
mod tests;
mod watch;
mod writes;

use std::sync::Arc;

use anyhow::Result;
use tokio::signal::unix::{SignalKind, signal};

use bus::Calendars;
use hub::{Hub, NAME, PATH};
use paths::Paths;

fn main() -> Result<()> {
    luft_dbus::panics::report();
    tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()?
        .block_on(serve())
}

async fn serve() -> Result<()> {
    let session = zbus::Connection::session().await?;
    let hub = Arc::new(Hub::new(
        Paths::from_environment()?,
        Box::new(sources::reach),
    )?);
    session
        .object_server()
        .at(PATH, Calendars::new(hub.clone()))
        .await?;
    session.request_name(NAME).await?;
    match zbus::Connection::system().await {
        Ok(system) => watch::follow(&hub, system),
        Err(error) => eprintln!("Not following the network and sleep: {error}"),
    }
    tokio::spawn(bus::announce(hub.clone(), session.clone()));
    tokio::spawn(bus::ringing(hub.clone(), session.clone()));
    tokio::spawn(alerts::run(hub.clone()));
    tokio::spawn(sync::run(hub));
    let mut terminate = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    tokio::select! {
        _ = session.closed() => {}
        _ = terminate.recv() => {}
        _ = interrupt.recv() => {}
    }
    Ok(())
}
