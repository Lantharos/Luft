mod apps;
mod error;
mod firewall;
mod listening;
mod network;
mod ports;
mod rules;
mod service;
mod store;

use std::sync::Arc;
use std::time::Instant;

use luft_dbus::objects::Settling;
use tokio::signal::unix::{SignalKind, signal};
use tokio::sync::Mutex;
use zbus::Connection;

use firewall::{Firewall, Followed};
use listening::Watcher;
use service::{NAME, PATH, Service};

async fn settled(deadline: Option<Instant>) {
    match deadline {
        Some(deadline) => tokio::time::sleep_until(deadline.into()).await,
        None => std::future::pending().await,
    }
}

async fn relayout(connection: &Connection, firewall: &Mutex<Firewall>) -> Option<Followed> {
    match network::read(connection).await {
        Ok(layout) => Some(firewall.lock().await.follow(layout).await),
        Err(error) => {
            eprintln!("Couldn't read the networks: {error}");
            None
        }
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> anyhow::Result<()> {
    luft_dbus::panics::report();
    let connection = Connection::system().await?;
    let mut changes = Settling::new(
        network::changes(&connection)
            .await
            .map_err(anyhow::Error::msg)?,
    );
    let layout = network::read(&connection).await.unwrap_or_else(|error| {
        eprintln!("Couldn't read the networks yet: {error}");
        Default::default()
    });
    let mut watcher = Watcher::start()?;
    let firewall = Firewall::start(layout).await?;
    watcher.adopt(firewall.cookies())?;
    let firewall = Arc::new(Mutex::new(firewall));
    let server = connection.object_server();
    server.at(PATH, Service::new(firewall.clone())).await?;
    connection.request_name(NAME).await?;
    let interface = server.interface::<_, Service>(PATH).await?;
    let mut terminate = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    let mut policy = luft_policy::Follow::start()?;
    loop {
        let deadline = firewall.lock().await.deadline();
        let followed = tokio::select! {
            changed = changes.settle() => {
                if !changed {
                    break;
                }
                let Some(followed) = relayout(&connection, &firewall).await else {
                    continue;
                };
                followed
            }
            changed = policy.changed() => {
                changed?;
                let Some(followed) = relayout(&connection, &firewall).await else {
                    continue;
                };
                followed
            }
            bound = watcher.next() => Followed {
                waiting: firewall.lock().await.observe(bound?).await,
                ..Followed::default()
            },
            () = settled(deadline) => Followed {
                waiting: firewall.lock().await.settle(),
                ..Followed::default()
            },
            _ = terminate.recv() => break,
            _ = interrupt.recv() => break,
        };
        let emitter = interface.signal_emitter();
        if followed.reclassified {
            interface.get().await.unclassified_changed(emitter).await?;
        }
        if followed.home {
            interface
                .get()
                .await
                .home_interfaces_changed(emitter)
                .await?;
        }
        if followed.waiting {
            interface.get().await.waiting_changed(emitter).await?;
        }
    }
    Ok(())
}
