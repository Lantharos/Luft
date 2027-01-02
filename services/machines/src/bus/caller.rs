//! Who may do what: Terrarium, which its sandbox names, and the helper that
//! shows Windows apps as windows of the desktop do anything. Anyone else who
//! isn't in a sandbox is treated as an agent, which drives its own machines
//! freely and needs the person at the screen to approve what it does to theirs.

use luft_identity::caller::{self, Caller as Sandboxing};
use luft_machines::types::{Action, Origin};
use zbus::Connection;
use zbus::message::Header;

use crate::error::Error;
use crate::hub::Hub;

const GUARD: &str = "/usr/libexec/roof/guard";
const TERRARIUM: &str = "com.lantharos.terrarium";
const SEAMLESS: &str = "/usr/libexec/luft-seamless";

pub enum Caller {
    Trusted,
    Agent { sender: String },
}

pub async fn of(connection: &Connection, header: &Header<'_>) -> Result<Caller, Error> {
    match caller::of_sender(connection, header).await {
        Sandboxing::You => {}
        Sandboxing::App(id) if id == TERRARIUM => return Ok(Caller::Trusted),
        Sandboxing::App(_) | Sandboxing::Unknown => {
            return Err(Error::NotAuthorized(
                "Apps in a sandbox can't reach virtual machines.".to_owned(),
            ));
        }
    }
    if caller::luft_program(connection, header, &[SEAMLESS])
        .await
        .is_some()
    {
        return Ok(Caller::Trusted);
    }
    Ok(Caller::Agent {
        sender: header.sender().map(ToString::to_string).unwrap_or_default(),
    })
}

pub async fn is_desktop(connection: &Connection, header: &Header<'_>) -> bool {
    caller::session_unit(connection, header)
        .await
        .is_some_and(|unit| unit.name == "kestrel.service")
        && caller::luft_program(connection, header, &[GUARD])
            .await
            .is_some()
}

fn wording(action: Action) -> &'static str {
    match action {
        Action::Stop => "stopping it",
        Action::Delete => "deleting it",
        Action::Run => "running commands in it",
        Action::Read => "reading a file in it",
        Action::Write => "writing a file in it",
        Action::Open => "opening an app in it",
        Action::Copy => "copying it",
        Action::Drive => "using its screen, keyboard and pointer",
        Action::Restore => "putting it back to a snapshot",
        Action::Change => "changing it",
    }
}

impl Caller {
    pub fn is_trusted(&self) -> bool {
        matches!(self, Self::Trusted)
    }

    /// Lets the call go on when the caller may do `action` to the machine:
    /// always to an agent's machine, and to yours once you approved exactly this.
    pub fn allow(&self, hub: &Hub, id: &str, action: Action, detail: &str) -> Result<(), Error> {
        let Self::Agent { sender } = self else {
            return Ok(());
        };
        let (origin, name) = hub
            .with(id, |entry| {
                (entry.config.origin.clone(), entry.config.name.clone())
            })
            .map_err(Error::from)?;
        if matches!(origin, Origin::Agent { .. }) || hub.grants.take(sender, id, action, detail) {
            return Ok(());
        }
        Err(Error::NeedsReview(format!(
            "{name} is yours, so {} needs you to approve it on the screen.",
            wording(action)
        )))
    }

    /// Whom a machine this caller makes belongs to.
    pub fn origin(&self, agent: Option<String>) -> Origin {
        match (self, agent) {
            (Self::Trusted, None) => Origin::You,
            (_, agent) => Origin::Agent {
                name: agent
                    .filter(|name| !name.trim().is_empty())
                    .unwrap_or_else(|| "An agent".to_owned()),
            },
        }
    }
}
