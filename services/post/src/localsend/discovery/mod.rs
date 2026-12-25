mod devices;
mod interfaces;
mod multicast;

use std::io;
use std::net::{Ipv4Addr, SocketAddr};
use std::time::{Duration, Instant};

pub use devices::{Device, Devices};
use futures_util::StreamExt;
use futures_util::stream::{self, FuturesUnordered};
use hyper::{Method, StatusCode};
use multicast::Multicast;
use tokio::time::sleep;

use crate::app::App;
use crate::events::Event;
use crate::localsend::client::{self, Target};
use crate::localsend::protocol::{Info, PORT, Presence, Scheme};

const REPEAT_ANNOUNCEMENT_AFTER: [Duration; 3] = [
    Duration::from_millis(100),
    Duration::from_millis(500),
    Duration::from_millis(2000),
];
const ANSWERS_WITHIN: Duration = Duration::from_secs(3);
const REACH_WITHIN: Duration = Duration::from_secs(2);
const SCAN_AT_ONCE: usize = 256;
const ANSWERS_AT_ONCE: usize = 16;

#[derive(PartialEq, Eq)]
struct Network {
    addresses: Vec<Ipv4Addr>,
    receiving: bool,
    announce: Option<String>,
}

impl Network {
    fn current(app: &App) -> Self {
        let addresses = interfaces::multicast_addresses(&app.home_interfaces.borrow());
        let sharing = app.sharing.borrow();
        Self {
            addresses,
            receiving: sharing.receiving(),
            announce: sharing
                .announces()
                .then(|| sharing.config.alias(&app.computer_name)),
        }
    }

    async fn serve(&self, app: &App) {
        let multicast = if self.receiving && !self.addresses.is_empty() {
            Multicast::bind(&self.addresses)
                .map_err(|error| eprintln!("luft-post: can't listen for announcements: {error}"))
                .ok()
        } else {
            None
        };
        let listen = async {
            if let Some(multicast) = &multicast {
                hear(app, multicast).await;
            }
        };
        let search = async {
            if self.announce.is_some()
                && let Some(multicast) = &multicast
            {
                announce(app, multicast).await;
            }
            loop {
                app.scans.notified().await;
                app.link.send(Event::Scanning { scanning: true });
                scan(app, multicast.as_ref(), &self.addresses).await;
                app.link.send(Event::Scanning { scanning: false });
            }
        };
        tokio::join!(listen, search);
    }
}

pub async fn run(app: &App) -> io::Result<()> {
    let links = interfaces::Changes::listen()?;
    let mut home = app.home_interfaces.subscribe();
    let mut sharing = app.sharing.subscribe();
    let mut network = Network::current(app);
    loop {
        let changed = async {
            loop {
                tokio::select! {
                    changed = links.changed() => changed?,
                    _ = home.changed() => {}
                    _ = sharing.changed() => {}
                }
                let next = Network::current(app);
                if network != next {
                    return io::Result::Ok(next);
                }
            }
        };
        let next = tokio::select! {
            biased;
            next = changed => next?,
            () = network.serve(app) => return Ok(()),
        };
        if network.addresses != next.addresses {
            app.devices.forget_older(Instant::now());
        }
        app.link.send(Event::Scanning { scanning: false });
        network = next;
    }
}

async fn announce(app: &App, multicast: &Multicast) {
    let message = serde_json::to_vec(&app.presence(Some(true))).expect("presence serializes");
    for delay in REPEAT_ANNOUNCEMENT_AFTER {
        sleep(delay).await;
        if !app.sharing.borrow().announces() {
            return;
        }
        multicast.send(&message).await;
    }
}

async fn scan(app: &App, multicast: Option<&Multicast>, addresses: &[Ipv4Addr]) {
    let since = Instant::now();
    let public = app.sharing.borrow().announces();
    if public && let Some(multicast) = multicast {
        tokio::join!(announce(app, multicast), sleep(ANSWERS_WITHIN));
    }
    if app.devices.is_empty_since(since) {
        ask_neighbours(app, addresses).await;
    }
    app.devices.forget_older(since);
}

async fn hear(app: &App, multicast: &Multicast) {
    let mut buffer = vec![0u8; 65536];
    let mut answers = FuturesUnordered::new();
    loop {
        let packet = tokio::select! {
            packet = multicast.receive(&mut buffer) => packet,
            Some(()) = answers.next() => continue,
        };
        let Ok((length, source)) = packet else {
            continue;
        };
        let Ok(presence) = serde_json::from_slice::<Presence>(&buffer[..length]) else {
            continue;
        };
        if presence.info.fingerprint == app.identity.fingerprint
            || !app.sharing.borrow().receiving()
            || answers.len() >= ANSWERS_AT_ONCE
        {
            continue;
        }
        answers.push(answer(app, multicast, presence, source));
    }
}

async fn answer(app: &App, multicast: &Multicast, presence: Presence, source: SocketAddr) {
    let address = SocketAddr::new(source.ip(), presence.port);
    let expected =
        (presence.protocol == Scheme::Https).then_some(presence.info.fingerprint.as_str());
    match reach(app, address, presence.protocol, expected).await {
        Ok(device) => app.devices.heard(device),
        Err(_) if presence.announce != Some(false) && app.sharing.borrow().announces() => {
            let reply =
                serde_json::to_vec(&app.presence(Some(false))).expect("presence serializes");
            multicast.send(&reply).await;
        }
        Err(_) => {}
    }
}

pub async fn reach(
    app: &App,
    address: SocketAddr,
    scheme: Scheme,
    expected: Option<&str>,
) -> io::Result<Device> {
    let target = Target {
        address,
        scheme,
        fingerprint: expected,
    };
    let mut connection = client::connect(&app.identity, &target, REACH_WITHIN).await?;
    let response = if app.admits(connection.fingerprint.as_deref()) {
        connection
            .post_json("register", &app.presence(None))
            .await?
    } else {
        connection
            .send(Method::GET, "info", client::empty(), None)
            .await?
    };
    if response.status() != StatusCode::OK {
        return Err(client::failed(response.status()));
    }
    let info: Info = client::json(response).await?;
    let fingerprint = connection
        .fingerprint
        .unwrap_or_else(|| info.fingerprint.clone());
    if fingerprint == app.identity.fingerprint {
        return Err(io::Error::other("that's this computer"));
    }
    let presence = Presence {
        info,
        port: address.port(),
        protocol: scheme,
        announce: None,
    };
    Ok(Device::new(
        &presence,
        fingerprint,
        address,
        scheme == Scheme::Https,
    ))
}

async fn ask_neighbours(app: &App, addresses: &[Ipv4Addr]) {
    let addresses = addresses
        .iter()
        .copied()
        .flat_map(interfaces::same_subnet_addresses);
    stream::iter(addresses)
        .map(|address| {
            reach(
                app,
                SocketAddr::new(address.into(), PORT),
                Scheme::Https,
                None,
            )
        })
        .buffer_unordered(SCAN_AT_ONCE)
        .for_each(|reached| async {
            if let Ok(device) = reached {
                app.devices.heard(device);
            }
        })
        .await;
}
