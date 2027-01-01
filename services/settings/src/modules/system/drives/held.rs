use futures_util::StreamExt;
use luft_dbus::power::MOUNTING;
use zbus::Connection;

use crate::modules::devices::power::proxies::{InhibitorRemovedStream, SessionManagerProxy};

/// What's in the session that holds off mounting, such as Disks while it changes a drive.
pub struct Held {
    session: SessionManagerProxy<'static>,
    released: InhibitorRemovedStream,
}

impl Held {
    pub async fn watch(session: &Connection) -> zbus::Result<Self> {
        let session = SessionManagerProxy::new(session).await?;
        Ok(Self {
            released: session.receive_inhibitor_removed().await?,
            session,
        })
    }

    pub async fn off(&self) -> bool {
        self.session.is_inhibited(MOUNTING).await.unwrap_or(false)
    }

    /// Waits for one of them to let go.
    pub async fn released(&mut self) {
        self.released.next().await;
    }
}
