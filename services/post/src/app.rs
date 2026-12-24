use std::collections::HashSet;
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::sync::{Notify, watch};

use crate::config::{Config, Visibility};
use crate::events::{Event, Link};
use crate::localsend::discovery::Devices;
use crate::localsend::protocol::{Info, PORT, Presence, Scheme, VERSION};
use crate::localsend::receive::Inbox;
use crate::localsend::send::Outbox;
use crate::localsend::tls::Identity;

pub struct App {
    pub identity: Identity,
    pub computer_name: String,
    pub sharing: watch::Sender<Sharing>,
    pub home_interfaces: watch::Sender<HashSet<String>>,
    pub devices: Devices,
    pub link: Link,
    pub inbox: Inbox,
    pub outbox: Outbox,
    pub scans: Notify,
}

#[derive(Default)]
pub struct Sharing {
    pub config: Config,
    policy: Option<Visibility>,
    pairing: Option<Pairing>,
}

impl Sharing {
    pub fn visibility(&self) -> Visibility {
        self.policy.unwrap_or(self.config.visibility)
    }

    pub fn receiving(&self) -> bool {
        self.visibility() != Visibility::NoOne
    }

    fn pin(&self) -> Option<&str> {
        self.pairing
            .as_ref()
            .filter(|pairing| Instant::now() < pairing.until)
            .map(|pairing| pairing.pin.as_str())
    }

    pub fn announces(&self) -> bool {
        match self.visibility() {
            Visibility::NoOne => false,
            Visibility::YourDevices => self.pin().is_some(),
            Visibility::Everyone => true,
        }
    }
}

const PAIRING_LASTS: Duration = Duration::from_secs(300);

struct Pairing {
    pin: String,
    until: Instant,
}

impl App {
    pub fn new(
        identity: Identity,
        computer_name: String,
        link: Link,
        policy: Option<Visibility>,
    ) -> Arc<Self> {
        Arc::new(Self {
            identity,
            computer_name,
            sharing: watch::Sender::new(Sharing {
                policy,
                ..Sharing::default()
            }),
            home_interfaces: watch::Sender::default(),
            devices: Devices::new(),
            link,
            inbox: Inbox::default(),
            outbox: Outbox::default(),
            scans: Notify::new(),
        })
    }

    pub fn configure(&self, config: Config) {
        let alias = config.alias(&self.computer_name);
        self.link.send(Event::Ready {
            alias,
            folder: config.folder(),
        });
        self.sharing.send_modify(|state| state.config = config);
    }

    pub fn info(&self) -> Info {
        Info {
            alias: self.sharing.borrow().config.alias(&self.computer_name),
            version: VERSION.into(),
            device_model: Some("Luft".into()),
            device_type: Some("desktop".into()),
            fingerprint: self.identity.fingerprint.clone(),
            download: false,
        }
    }

    pub fn presence(&self, announce: Option<bool>) -> Presence {
        Presence {
            info: self.info(),
            port: PORT,
            protocol: Scheme::Https,
            announce,
        }
    }

    pub fn decide(&self, policy: Option<Visibility>) {
        self.sharing.send_if_modified(|state| {
            let changed = state.policy != policy;
            state.policy = policy;
            changed
        });
    }

    pub fn trusts(&self, fingerprint: &str) -> bool {
        self.sharing.borrow().config.trusts(fingerprint)
    }

    pub fn start_pairing(&self, pin: String) {
        self.sharing.send_modify(|state| {
            state.pairing = Some(Pairing {
                pin,
                until: Instant::now() + PAIRING_LASTS,
            })
        });
    }

    pub fn stop_pairing(&self) {
        self.sharing
            .send_if_modified(|state| state.pairing.take().is_some());
    }

    pub fn pairing_pin(&self) -> Option<String> {
        self.sharing.borrow().pin().map(str::to_owned)
    }

    pub fn admits(&self, fingerprint: Option<&str>) -> bool {
        let sharing = self.sharing.borrow();
        sharing.announces()
            || (sharing.visibility() == Visibility::YourDevices
                && fingerprint.is_some_and(|fingerprint| sharing.config.trusts(fingerprint)))
    }
}

pub fn random_id() -> String {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).expect("the system has randomness");
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}
