use std::time::Duration;

use zbus::{Connection, Proxy};

const SERVICE: &str = "org.freedesktop.NetworkManager";
const PATH: &str = "/org/freedesktop/NetworkManager";
const FULL: u32 = 4;
const CHECK: Duration = Duration::from_secs(3);

/// NetworkManager, which knows whether the network lets you online by
/// fetching a page the network answers with its own until you sign in.
pub struct Network(Proxy<'static>);

impl Network {
    pub async fn find() -> zbus::Result<Self> {
        let system = Connection::system().await?;
        Ok(Self(Proxy::new(&system, SERVICE, PATH, SERVICE).await?))
    }

    /// The page the network answers with its own, unless you're online.
    pub async fn page(&self) -> zbus::Result<Option<String>> {
        if self.0.get_property::<u32>("Connectivity").await? == FULL {
            return Ok(None);
        }
        self.0.get_property("ConnectivityCheckUri").await.map(Some)
    }

    /// Waits until the network lets you online, which NetworkManager only
    /// looks at minutes apart when it isn't asked.
    pub async fn online(&self) {
        loop {
            tokio::time::sleep(CHECK).await;
            if self.0.call("CheckConnectivity", &()).await == Ok(FULL) {
                return;
            }
        }
    }
}
