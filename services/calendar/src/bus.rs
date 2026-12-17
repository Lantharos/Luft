use std::sync::Arc;

use luft_calendar::types::{CalendarChange, NewEvent};
use luft_dbus_macros::introspect;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, interface};

use crate::hub::Hub;
use crate::model::{Calendar, Known, Origin, ids};
use crate::sources::subscription;
use crate::store::{Choice, Objects, Subscription};
use crate::{sync, writes};

luft_dbus::errors!("com.lantharos.Calendar1.Error" {
    Gone,
    ReadOnly,
    Unreadable,
});

const SHELL: &str = "/usr/libexec/roof/shell";
const EXTENSIONS: &str = "/usr/libexec/roof/roof-extensions";
const SETTINGS: &str = "/usr/lib/sabine/com.lantharos.settings/settings";

async fn admit(
    connection: &Connection,
    header: &Header<'_>,
    programs: &[&str],
) -> Result<(), Error> {
    luft_identity::caller::luft_program(connection, header, programs)
        .await
        .map(drop)
        .ok_or_else(|| {
            eprintln!("Refused a caller that isn't the desktop or Settings from the system image");
            Error::NotAuthorized(
                "Only the desktop and Settings can reach your calendars.".to_owned(),
            )
        })
}

fn json<T: serde::Serialize>(value: &T) -> String {
    serde_json::to_string(value).expect("bus answers always serialize")
}

fn parse<T: for<'de> serde::Deserialize<'de>>(text: &str) -> Result<T, Error> {
    serde_json::from_str(text)
        .map_err(|_| Error::Unreadable("That request couldn't be read.".to_owned()))
}

pub struct Calendars {
    hub: Arc<Hub>,
}

impl Calendars {
    pub fn new(hub: Arc<Hub>) -> Self {
        Self { hub }
    }
}

#[introspect]
#[interface(name = "com.lantharos.Calendar1")]
impl Calendars {
    async fn calendars(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SHELL, SETTINGS, EXTENSIONS]).await?;
        Ok(json(&self.hub.state().infos()))
    }

    async fn events(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        start: i64,
        end: i64,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SHELL, SETTINGS, EXTENSIONS]).await?;
        Ok(json(&self.hub.state().events(start, end)))
    }

    async fn create_event(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        calendar: String,
        event: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        Ok(writes::create(&self.hub, &calendar, parse::<NewEvent>(&event)?).await?)
    }

    async fn update_event(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        event: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        Ok(writes::update(&self.hub, &id, parse::<NewEvent>(&event)?).await?)
    }

    async fn delete_event(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        Ok(writes::delete(&self.hub, &id).await?)
    }

    async fn change_calendar(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        calendar: String,
        change: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        let change: CalendarChange = parse(&change)?;
        {
            let mut state = self.hub.state();
            if state.get(&calendar).is_none() {
                return Err(Error::Gone("That calendar isn't there anymore.".to_owned()));
            }
            let choice: &mut Choice = state.settings.choices.entry(calendar).or_default();
            if let Some(title) = change.title {
                choice.title = Some(title.trim().to_owned()).filter(|title| !title.is_empty());
            }
            if let Some(color) = change.color {
                choice.color = Some(color);
            }
            if let Some(shown) = change.shown {
                choice.hidden = !shown;
            }
            self.hub.save_settings(&state);
        }
        self.hub.changed().await;
        Ok(())
    }

    async fn subscribe(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        url: String,
        title: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        let address =
            subscription::address(&url).map_err(|error| Error::Unreadable(error.to_string()))?;
        let id = ids::random();
        {
            let mut state = self.hub.state();
            let known = Known {
                id: id.clone(),
                origin: Origin::Subscription {
                    url: address.to_string(),
                },
                title: address.host_str().unwrap_or_default().to_owned(),
                color: None,
                writable: false,
            };
            state
                .calendars
                .push(Calendar::new(known, Objects::default()));
            state.settings.subscriptions.push(Subscription {
                id: id.clone(),
                url: address.to_string(),
            });
            let title = Some(title.trim().to_owned()).filter(|title| !title.is_empty());
            if title.is_some() {
                state.settings.choices.insert(
                    id.clone(),
                    Choice {
                        title,
                        ..Choice::default()
                    },
                );
            }
        }
        if let Err(error) = sync::subscription(&self.hub, &id).await {
            let mut state = self.hub.state();
            state.calendars.retain(|calendar| calendar.id() != id);
            state
                .settings
                .subscriptions
                .retain(|subscription| subscription.id != id);
            state.settings.choices.remove(&id);
            return Err(Error::Unreadable(format!("{error:#}")));
        }
        {
            let mut state = self.hub.state();
            self.hub.save_settings(&state);
            self.hub.save_known(&mut state);
        }
        self.hub.changed().await;
        Ok(id)
    }

    async fn remove_calendar(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        calendar: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        {
            let mut state = self.hub.state();
            let subscribed = state
                .get(&calendar)
                .is_some_and(|found| matches!(found.known.origin, Origin::Subscription { .. }));
            if !subscribed {
                return Err(Error::ReadOnly(
                    "Only subscribed calendars can be removed here.".to_owned(),
                ));
            }
            state.calendars.retain(|found| found.id() != calendar);
            state
                .settings
                .subscriptions
                .retain(|subscription| subscription.id != calendar);
            state.settings.choices.remove(&calendar);
            self.hub.save_settings(&state);
            self.hub.save_known(&mut state);
        }
        self.hub.forget_contents(&calendar);
        self.hub.changed().await;
        Ok(())
    }

    async fn refresh(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        self.hub.refresh();
        Ok(())
    }

    #[zbus(signal)]
    pub async fn changed(emitter: &SignalEmitter<'_>) -> zbus::Result<()>;
}
