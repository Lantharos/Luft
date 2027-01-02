use adler::{App, Builder, Event, Topic, command, commands, events, topics};
use luft_network::actions::{self, Activate, Join};
use luft_network::{self as network, Failure, Network, Observer, airplane};
use settings_lib::traffic::{self, Traffic};

use super::super::{following, outside};

/// The networks around and the connections there are, unless nothing manages them.
static NETWORK: Topic<Option<Network>> = Topic::new("network");
/// A network couldn’t be joined.
static NETWORK_FAILED: Event<Failure> = Event::new("network-failed");

#[derive(Clone)]
struct Watching(App);

impl Observer for Watching {
    fn changed(&self, network: Network) {
        self.0.send(&NETWORK, &Some(network));
    }

    fn failed(&self, failure: Failure) {
        self.0.emit(&NETWORK_FAILED, failure);
    }
}

/// Follows the networks until `luft_network::close`, looking for more when asked to scan.
pub async fn follow(app: &App, scan: bool) {
    following(app, &NETWORK, async {
        let found = network::subscribe(Watching(app.clone()), scan).await?;
        app.send(&NETWORK, &Some(found));
        Ok(())
    })
    .await;
}

/// Says what the networks are like now.
pub async fn load(app: &App) {
    app.send(&NETWORK, &network::network().await.ok());
}

/// How much went through a device since the computer started.
#[command]
async fn read_traffic(device: String) -> Result<Traffic, String> {
    traffic::sample(&device).await
}

#[command]
async fn set_wifi(enabled: bool) -> Result<(), String> {
    actions::set_wifi(enabled).await
}

#[command]
async fn set_airplane_mode(enabled: bool) -> Result<(), String> {
    airplane::set(enabled).await
}

#[command]
async fn scan_for_wifi(device: String) {
    actions::scan(&device).await;
}

#[command]
async fn join_wifi(join: Join) -> Result<(), String> {
    actions::join(join).await
}

/// Connects with a saved connection, on a device of its own choice unless one is given.
#[command]
async fn activate_connection(
    connection: Option<String>,
    device: Option<String>,
) -> Result<(), String> {
    actions::activate(Activate { connection, device }).await
}

/// Ends whatever a device is connected to.
#[command]
async fn disconnect_device(device: String) -> Result<(), String> {
    actions::disconnect(&device).await
}

/// Ends an active connection.
#[command]
async fn deactivate_connection(active: String) -> Result<(), String> {
    actions::deactivate(&active).await
}

#[command]
async fn forget_connection(connection: String) -> Result<(), String> {
    network::remove(&connection).await
}

pub fn network(app: Builder) -> Builder {
    app.commands(commands![read_traffic])
        .commands(outside(commands![
            set_wifi,
            set_airplane_mode,
            scan_for_wifi,
            join_wifi,
            activate_connection,
            disconnect_device,
            deactivate_connection,
            forget_connection,
        ]))
        .topics(topics![NETWORK])
        .events(events![NETWORK_FAILED])
}
