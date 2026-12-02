use std::io::Write;
use std::sync::Arc;

use anyhow::Context;
use luft_accounts::types::{CalendarAccount, Service};
use luft_dbus_macros::introspect;
use zbus::message::Header;
use zbus::{Connection, OwnedFd, interface};

use super::{CALENDAR, Error, admit, json};
use crate::calendars;
use crate::hub::Hub;

pub struct Calendars {
    hub: Arc<Hub>,
}

impl Calendars {
    pub fn new(hub: Arc<Hub>) -> Self {
        Self { hub }
    }
}

#[introspect]
#[interface(name = "com.lantharos.Accounts1.Calendars")]
impl Calendars {
    async fn accounts(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        admit(connection, &header, &[CALENDAR]).await?;
        let accounts: Vec<CalendarAccount> = self
            .hub
            .records()
            .all()
            .iter()
            .filter(|record| record.uses(Service::Calendars))
            .map(|record| CalendarAccount {
                id: record.id.clone(),
                provider: record.provider,
                name: record.name.clone(),
            })
            .collect();
        Ok(json(&accounts))
    }

    async fn access(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        account: String,
        sink: OwnedFd,
    ) -> Result<(), Error> {
        admit(connection, &header, &[CALENDAR]).await?;
        let access = calendars::access(&self.hub, &account).await?;
        let encoded = serde_json::to_vec(&access).expect("access always serializes");
        tokio::task::spawn_blocking(move || {
            std::fs::File::from(std::os::fd::OwnedFd::from(sink)).write_all(&encoded)
        })
        .await
        .context("Handing over the sign-in stopped unexpectedly.")?
        .context("The sign-in couldn't be handed over.")?;
        Ok(())
    }
}
