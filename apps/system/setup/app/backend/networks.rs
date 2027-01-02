use adler::{App, Event, Topic, command};
use setup_lib::network::actions::{self, Activate, Join};
use setup_lib::network::{self, Failure, Network, Observer};

/// The networks around, while somebody looks at them.
pub static NETWORKS: Topic<Network> = Topic::new("networks");
/// A network couldn’t be joined.
pub static NETWORK_FAILED: Event<Failure> = Event::new("network-failed");

#[derive(Clone)]
struct Watching(App);

impl Observer for Watching {
    fn changed(&self, network: Network) {
        self.0.send(&NETWORKS, &network);
    }

    fn failed(&self, failure: Failure) {
        self.0.emit(&NETWORK_FAILED, failure);
    }
}

/// Looks for networks and keeps them up to date until they’re closed.
#[command]
pub async fn open_networks(app: App) -> Result<(), String> {
    let found = network::subscribe(Watching(app.clone()), true).await?;
    app.send(&NETWORKS, &found);
    Ok(())
}

#[command]
pub fn close_networks() {
    network::close();
}

#[command]
pub async fn set_wifi(enabled: bool) -> Result<(), String> {
    actions::set_wifi(enabled).await
}

#[command]
pub async fn join_wifi(join: Join) -> Result<(), String> {
    actions::join(join).await
}

/// Connects to a network the computer knows already.
#[command]
pub async fn activate_wifi(connection: String, device: String) -> Result<(), String> {
    actions::activate(Activate {
        connection: Some(connection),
        device: Some(device),
    })
    .await
}
