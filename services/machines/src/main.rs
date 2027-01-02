mod bus;
mod config;
mod documents;
mod error;
mod files;
mod guest;
mod host;
mod hub;
mod luft;
mod memory;
mod paths;
mod qemu;
mod seamless;
mod systemd;
mod windows;

use std::sync::Arc;
use std::time::Duration;

use anyhow::Result;
use luft_dbus::idle::Idle;
use tokio::signal::unix::{SignalKind, signal};

use bus::{Machines, NAME, PATH};
use host::Host;
use hub::{Hub, leaving, thumbnails};
use paths::Paths;

const EXIT_WHEN_IDLE_FOR: Duration = Duration::from_secs(30);

fn main() -> Result<()> {
    luft_dbus::panics::report();
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()?;
    let served = runtime.block_on(serve());
    runtime.shutdown_background();
    served
}

/// Returns once no machine runs or is being prepared, no app watches and no
/// call came for half a minute. Running machines keep going without the
/// service, which takes them up again when it next starts.
async fn until_idle(hub: &Hub, idle: &Idle) {
    loop {
        idle.wait(EXIT_WHEN_IDLE_FOR).await;
        let quiet = hub.quiet.notified();
        tokio::pin!(quiet);
        quiet.as_mut().enable();
        if hub.running() == 0 && !hub.thumbnails.watching() {
            return;
        }
        quiet.await;
    }
}

async fn serve() -> Result<()> {
    let bus = zbus::Connection::session().await?;
    let hub = Arc::new(Hub::new(
        Paths::from_environment()?,
        Host::discover()?,
        bus.clone(),
    ));
    hub.load().await?;
    let idle = Arc::new(Idle::default());
    bus.object_server()
        .at(PATH, Machines::new(hub.clone(), idle.clone()))
        .await?;
    bus.request_name(NAME).await?;
    tokio::spawn(thumbnails::run(hub.clone()));
    tokio::spawn(memory::pressure::watch(hub.pressure.clone()));
    let mut terminate = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    tokio::select! {
        _ = terminate.recv() => leaving::session_ended(&hub).await,
        _ = interrupt.recv() => {}
        () = until_idle(&hub, &idle) => {}
    }
    bus.release_name(NAME).await?;
    Ok(())
}
