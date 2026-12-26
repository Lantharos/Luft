use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use futures_util::StreamExt;
use luft_i18n::t;
use zbus::{Connection, Proxy, Variant};

use crate::L10N;

const NAME: &str = "org.freedesktop.Notifications";
const PATH: &str = "/org/freedesktop/Notifications";
const OPEN: &str = "default";
pub const SETTINGS: &str = "luft-settings:accounts";

#[derive(Clone)]
pub struct Notifier {
    session: Connection,
    targets: Arc<Mutex<HashMap<u32, String>>>,
}

impl Notifier {
    pub fn new(session: Connection) -> Self {
        Self {
            session,
            targets: Arc::default(),
        }
    }

    pub async fn send(&self, summary: &str, body: &str, target: &str) {
        let sent = async {
            let notifications = Proxy::new(&self.session, NAME, PATH, NAME).await?;
            let hints = HashMap::from([("desktop-entry", Variant::from("com.lantharos.settings"))]);
            notifications
                .call::<_, _, u32>(
                    "Notify",
                    &(
                        t!(L10N, "notification-source"),
                        0u32,
                        "folder-remote",
                        summary,
                        body,
                        vec![OPEN, &t!(L10N, "notification-open")],
                        hints,
                        -1i32,
                    ),
                )
                .await
        };
        match sent.await {
            Ok(id) => {
                self.targets
                    .lock()
                    .expect("never poisoned")
                    .insert(id, target.to_owned());
            }
            Err(error) => eprintln!("Couldn't show a notification: {error}"),
        }
    }

    pub async fn listen(self) {
        let listening = async {
            let notifications = Proxy::new(&self.session, NAME, PATH, NAME).await?;
            let mut invoked = notifications.receive_signal("ActionInvoked").await?;
            let mut closed = notifications.receive_signal("NotificationClosed").await?;
            loop {
                tokio::select! {
                    signal = invoked.next() => {
                        let Some(signal) = signal else { break };
                        let (id, action): (u32, String) = signal.body().deserialize()?;
                        let target = self.targets.lock().expect("never poisoned").remove(&id);
                        if let (OPEN, Some(target)) = (action.as_str(), target) {
                            open(&target);
                        }
                    }
                    signal = closed.next() => {
                        let Some(signal) = signal else { break };
                        if let Ok((id, _)) = signal.body().deserialize::<(u32, u32)>() {
                            self.targets.lock().expect("never poisoned").remove(&id);
                        }
                    }
                }
            }
            zbus::Result::Ok(())
        };
        if let Err(error) = listening.await {
            eprintln!("Not following notifications: {error}");
        }
    }
}

pub fn open(target: &str) {
    let target = target.to_owned();
    tokio::spawn(async move {
        match tokio::process::Command::new("gio")
            .args(["open", "--", &target])
            .status()
            .await
        {
            Ok(_) => {}
            Err(error) => eprintln!("Couldn't open {target}: {error}"),
        }
    });
}
