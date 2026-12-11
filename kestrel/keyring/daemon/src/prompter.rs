use std::collections::HashMap;
use std::io::Read;
use std::os::fd::OwnedFd;
use std::sync::atomic::{AtomicU64, Ordering};

use futures_util::StreamExt;
use zbus::Connection;
use zbus::{Fd, OwnedVariant, Variant};
use zeroize::Zeroizing;

const NAME: &str = "com.lantharos.Kestrel";
const PATH: &str = "/com/lantharos/Kestrel/KeyringPrompter";
const INTERFACE: &str = "com.lantharos.Kestrel.KeyringPrompter";

const PATIENCE: std::time::Duration = std::time::Duration::from_secs(60);
const CHOSEN: u32 = 0;
const REFUSED: u32 = 1;
const LONGEST_PASSWORD: usize = 4096;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Answer {
    Allowed { remember: bool },
    Denied { remember: bool },
    Dismissed,
}

#[derive(Default)]
pub struct Request<'a> {
    pub title: &'a str,
    pub body: &'a str,
    pub app: &'a str,
    pub icon: &'a str,
    pub warning: &'a str,
    pub label: &'a str,
    pub action: &'a str,
    pub remember: bool,
    pub fingerprint: bool,
    pub numeric: bool,
    pub confirm: bool,
}

impl Request<'_> {
    fn options(&self, action_key: &'static str) -> HashMap<&'static str, Variant<'_>> {
        let mut options = HashMap::new();
        for (key, value) in [
            ("title", self.title),
            ("body", self.body),
            ("app", self.app),
            ("icon", self.icon),
            ("warning", self.warning),
            ("label", self.label),
        ] {
            if !value.is_empty() {
                options.insert(key, Variant::from(value));
            }
        }
        if !self.action.is_empty() {
            options.insert(action_key, Variant::from(self.action));
        }
        for (key, value) in [
            ("remember", self.remember),
            ("fingerprint", self.fingerprint),
            ("numeric", self.numeric),
            ("confirm", self.confirm),
        ] {
            if value {
                options.insert(key, Variant::from(true));
            }
        }
        options
    }
}

pub struct Prompter {
    connection: Connection,
    next: AtomicU64,
}

impl Prompter {
    pub fn new(connection: Connection) -> Self {
        Self {
            connection,
            next: AtomicU64::new(1),
        }
    }

    pub fn handle(&self) -> String {
        format!("keyring-{}", self.next.fetch_add(1, Ordering::Relaxed))
    }

    async fn shown(&self) -> bool {
        let Ok(bus) = zbus::fdo::DBusProxy::new(&self.connection).await else {
            return false;
        };
        let name = zbus::names::BusName::from_static_str(NAME).expect("a valid bus name");
        let Ok(mut owners) = bus.receive_name_owner_changed_with_args(&[(0, NAME)]).await else {
            return bus.name_has_owner(name).await.unwrap_or(false);
        };
        if bus.name_has_owner(name).await.unwrap_or(false) {
            return true;
        }
        let appeared = async {
            while let Some(signal) = owners.next().await {
                if signal
                    .args()
                    .is_ok_and(|args| args.new_owner.as_ref().is_some())
                {
                    return true;
                }
            }
            false
        };
        if tokio::time::timeout(PATIENCE, appeared)
            .await
            .unwrap_or(false)
        {
            return true;
        }
        eprintln!("Kestrel isn't there to ask");
        false
    }

    pub async fn access(&self, handle: &str, request: &Request<'_>) -> Answer {
        if !self.shown().await {
            return Answer::Dismissed;
        }
        let reply = self
            .connection
            .call_method(
                Some(NAME),
                PATH,
                Some(INTERFACE),
                "Access",
                &(handle, request.options("allow")),
            )
            .await;
        let Ok(reply) = reply else {
            return Answer::Dismissed;
        };
        let Ok((response, results)) = reply
            .body()
            .deserialize::<(u32, HashMap<String, OwnedVariant>)>()
        else {
            return Answer::Dismissed;
        };
        let remember = results
            .get("remember")
            .and_then(|value| bool::try_from(value).ok())
            .unwrap_or(false);
        match response {
            CHOSEN => Answer::Allowed { remember },
            REFUSED => Answer::Denied { remember },
            _ => Answer::Dismissed,
        }
    }

    pub async fn password(
        &self,
        handle: &str,
        request: &Request<'_>,
    ) -> Option<Zeroizing<Vec<u8>>> {
        if !self.shown().await {
            return None;
        }
        let (reader, writer) = rustix::pipe::pipe_with(rustix::pipe::PipeFlags::CLOEXEC).ok()?;
        let reply = self
            .connection
            .call_method(
                Some(NAME),
                PATH,
                Some(INTERFACE),
                "Password",
                &(handle, request.options("continue"), Fd::from(&writer)),
            )
            .await;
        drop(writer);
        let reply = reply
            .inspect_err(|error| eprintln!("Kestrel couldn't ask for a password: {error}"))
            .ok()?;
        let response = reply.body().deserialize::<u32>().ok()?;
        if response != CHOSEN {
            return None;
        }
        tokio::task::spawn_blocking(move || read_all(reader))
            .await
            .ok()
            .flatten()
    }

    pub async fn close(&self, handle: &str) {
        let _ = self
            .connection
            .call_method(Some(NAME), PATH, Some(INTERFACE), "Close", &(handle,))
            .await;
    }
}

fn read_all(reader: OwnedFd) -> Option<Zeroizing<Vec<u8>>> {
    let mut pipe = std::fs::File::from(reader);
    let mut secret = Zeroizing::new(vec![0; LONGEST_PASSWORD]);
    let mut length = 0;
    while length < secret.len() {
        match pipe.read(&mut secret[length..]).ok()? {
            0 => break,
            read => length += read,
        }
    }
    secret.truncate(length);
    Some(secret)
}
