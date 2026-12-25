use std::sync::Arc;

use luft_calendar::types::CalendarChange;
use luft_dbus_macros::introspect;
use zbus::message::Header;
use zbus::object_server::SignalEmitter;
use zbus::{Connection, DBusError, ObjectPath, interface};

use crate::hub::{Hub, PATH};
use crate::ics::FixedRepeat;
use crate::model::{Calendar, Known, Origin, ids};
use crate::sources::subscription;
use crate::store::{Choice, Objects, Subscription, files};
use crate::sync;
use crate::writes::{self, Ask};

luft_dbus::errors!("com.lantharos.Calendar1.Error" {
    Offline,
    Unavailable,
    SignIn,
    ReadOnly,
    Gone,
    Changed,
    Refused,
    Unmovable,
    FixedRepeat,
    Crossing,
    Unreadable,
});

impl From<FixedRepeat> for Error {
    fn from(FixedRepeat: FixedRepeat) -> Self {
        Self::FixedRepeat("That event repeats in a way that can't move to that day.".to_owned())
    }
}

/// What to say about an error, without its name on the bus.
pub fn words(error: &anyhow::Error) -> String {
    error
        .downcast_ref::<Error>()
        .and_then(|named| named.description())
        .map_or_else(|| format!("{error:#}"), str::to_owned)
}

/// Tells the desktop that calendars or events changed, once for changes that
/// come together.
pub async fn announce(hub: Arc<Hub>, session: Connection) {
    let emitter = SignalEmitter::from_parts(session, ObjectPath::from_static_str_unchecked(PATH));
    loop {
        hub.announced().await;
        if let Err(error) = Calendars::changed(&emitter).await {
            eprintln!("Couldn't announce a change: {error}");
        }
    }
}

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

fn parse_word<T: for<'de> serde::Deserialize<'de>>(word: &str) -> Result<T, Error> {
    parse(&json(&word))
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
        event: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        Ok(writes::create(&self.hub, parse(&event)?).await?)
    }

    async fn update_event(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        version: String,
        scope: String,
        event: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        let ask = Ask::new(&id, &version, parse_word(&scope)?)?;
        Ok(writes::update(&self.hub, &ask, parse(&event)?).await?)
    }

    async fn delete_event(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        id: String,
        version: String,
        scope: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        let ask = Ask::new(&id, &version, parse_word(&scope)?)?;
        Ok(writes::delete(&self.hub, &ask).await?)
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
        self.hub.changed();
        Ok(())
    }

    async fn create_calendar(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        title: String,
        color: String,
    ) -> Result<String, Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        let title = title.trim();
        if title.is_empty() {
            return Err(Error::Unreadable("Give the calendar a name.".to_owned()));
        }
        Ok(self.hub.add_local(title, color))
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
            subscription::address(&url).map_err(|error| Error::Unreadable(words(&error)))?;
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
                addresses: Vec::new(),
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
            return Err(Error::Unreadable(words(&error)));
        }
        {
            let mut state = self.hub.state();
            self.hub.save_settings(&state);
            self.hub.save_known(&mut state);
        }
        self.hub.changed();
        Ok(id)
    }

    async fn remove_calendar(
        &self,
        #[zbus(connection)] connection: &Connection,
        #[zbus(header)] header: Header<'_>,
        calendar: String,
    ) -> Result<(), Error> {
        admit(connection, &header, &[SHELL, SETTINGS]).await?;
        let _writing = self.hub.writing.lock().await;
        let events = {
            let mut state = self.hub.state();
            let added = state.settings.added.contains(&calendar);
            let subscribed = state
                .get(&calendar)
                .is_some_and(|found| matches!(found.known.origin, Origin::Subscription { .. }));
            if !added && !subscribed {
                return Err(Error::ReadOnly(
                    "Only subscriptions and calendars added on this computer can be removed here."
                        .to_owned(),
                ));
            }
            state.calendars.retain(|found| found.id() != calendar);
            state.settings.added.retain(|id| *id != calendar);
            state
                .settings
                .subscriptions
                .retain(|subscription| subscription.id != calendar);
            state.settings.choices.remove(&calendar);
            self.hub.save_settings(&state);
            self.hub.save_known(&mut state);
            if added {
                self.hub.paths.kept(&calendar)
            } else {
                self.hub.paths.contents(&calendar)
            }
        };
        files::remove(&events);
        self.hub.changed();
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
