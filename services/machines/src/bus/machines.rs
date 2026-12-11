use std::os::fd::OwnedFd;
use std::sync::Arc;

use luft_dbus::idle::Idle;
use luft_machines::types::Action;
use zbus::message::Header;
use zbus::{Connection, OwnedFd as BusFd};

use super::caller;
use crate::error::{Error, not_now};
use crate::hub::Hub;
use crate::qemu::run::Run;

pub(super) fn json<T: serde::Serialize>(value: &T) -> String {
    serde_json::to_string(value).expect("bus answers always serialize")
}

pub(super) fn parse<T: for<'de> serde::Deserialize<'de>>(text: &str) -> Result<T, Error> {
    serde_json::from_str(text)
        .map_err(|_| Error::Invalid("That request couldn't be read.".to_owned()))
}

pub(super) fn file(fd: BusFd) -> tokio::fs::File {
    tokio::fs::File::from_std(std::fs::File::from(OwnedFd::from(fd)))
}

pub struct Machines {
    pub(super) hub: Arc<Hub>,
    pub(super) idle: Arc<Idle>,
}

impl Machines {
    pub fn new(hub: Arc<Hub>, idle: Arc<Idle>) -> Self {
        Self { hub, idle }
    }

    pub(super) async fn allowed(
        &self,
        connection: &Connection,
        header: &Header<'_>,
        id: &str,
        action: Action,
        detail: &str,
    ) -> Result<caller::Caller, Error> {
        let caller = caller::of(connection, header).await?;
        caller.allow(&self.hub, id, action, detail)?;
        Ok(caller)
    }

    pub(super) fn running(&self, id: &str) -> Result<Arc<Run>, Error> {
        Ok(self
            .hub
            .run(id)?
            .ok_or_else(|| not_now("The machine isn't running."))?)
    }

    pub(super) async fn activity<T>(
        &self,
        id: &str,
        doing: String,
        work: impl Future<Output = T>,
    ) -> T {
        self.hub
            .update(id, |entry| entry.activity = Some(doing.clone()))
            .await;
        let done = work.await;
        self.hub
            .update(id, |entry| {
                if entry.activity.as_ref() == Some(&doing) {
                    entry.activity = None;
                }
            })
            .await;
        done
    }
}
