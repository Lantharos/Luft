mod cards;
mod devices;

use std::fs;

use anyhow::Result;
use luft_dbus_macros::introspect;
use tokio::sync::mpsc;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, proxy};

use crate::account::Account;
use crate::service::{Kiosk, PATH};
use cards::Cards;
use devices::{Devices, Plugged, card_reader_plugged};

const GROUPS: &str = "/etc/group";
const ADMINISTRATORS: &str = "wheel";

#[introspect]
#[proxy(
    interface = "com.lantharos.SignIn1",
    default_service = "com.lantharos.SignIn1",
    default_path = "/com/lantharos/SignIn1"
)]
trait SignIn {
    fn present(&self) -> zbus::Result<Vec<u32>>;
}

/// The members of the administrators' group, by number.
fn administrators() -> Vec<u32> {
    let groups = fs::read_to_string(GROUPS).unwrap_or_default();
    let members = groups.lines().find_map(|line| {
        line.strip_prefix(ADMINISTRATORS)?
            .strip_prefix(':')?
            .rsplit(':')
            .next()
    });
    members
        .into_iter()
        .flat_map(|members| members.split(','))
        .filter_map(Account::named)
        .map(|account| account.uid)
        .collect()
}

async fn administrator_here(connection: &Connection) -> zbus::Result<bool> {
    let present = SignInProxy::new(connection).await?.present().await?;
    let administrators = administrators();
    Ok(present.iter().any(|uid| administrators.contains(uid)))
}

/// Tells kiosk and one-app sessions whenever a security key or smart card an administrator of
/// this computer enrolled is plugged in, put in a reader or tapped onto one, so they offer the
/// way out. Waits on the kernel and pcscd, and does nothing in between.
pub async fn watch(connection: Connection) -> Result<()> {
    let (arrived, mut arrivals) = mpsc::unbounded_channel();
    let cards = Cards::new(arrived.clone());
    if card_reader_plugged() {
        cards.watch(true);
    }
    let devices = Devices::open()?;
    let emitter = SignalEmitter::new(&connection, PATH)?;
    loop {
        tokio::select! {
            plugged = devices.next() => match plugged? {
                Plugged::SecurityKey => { let _ = arrived.send(()); }
                Plugged::CardReader => cards.watch(false),
            },
            Some(()) = arrivals.recv() => match administrator_here(&connection).await {
                Ok(true) => Kiosk::administrator_arrived(&emitter).await?,
                Ok(false) => {}
                Err(error) => eprintln!("Couldn't ask the sign-in service who is here: {error}"),
            },
        }
    }
}
