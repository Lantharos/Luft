use std::sync::Arc;

use anyhow::Result;
use url::Url;

use super::{Ask, gone, read_only};
use crate::bus::Error;
use crate::hub::Hub;
use crate::ics::{self, Component, time};
use crate::model::{Known, Origin, ids};
use crate::sources::http::Auth;
use crate::sources::{blocking, caldav};
use crate::store::Object;

/// Where a calendar's events are written.
#[derive(Clone)]
pub enum Home {
    Local,
    Server { collection: Url, auth: Auth },
}

/// A calendar whose events can be changed.
#[derive(Clone)]
pub struct Place {
    pub hub: Arc<Hub>,
    pub known: Known,
    pub home: Home,
}

impl Place {
    pub async fn open(hub: &Arc<Hub>, calendar: &str) -> Result<Self> {
        let known = hub
            .state()
            .get(calendar)
            .map(|calendar| calendar.known.clone())
            .ok_or_else(|| Error::Gone("That calendar isn't there anymore.".to_owned()))?;
        if !known.writable {
            return Err(read_only());
        }
        let home = match &known.origin {
            Origin::Local => Home::Local,
            Origin::Account { account, remote } => Home::Server {
                auth: hub.reach(account).await?.auth,
                collection: Url::parse(remote)?,
            },
            Origin::Subscription { .. } => return Err(read_only()),
        };
        Ok(Self {
            hub: hub.clone(),
            known,
            home,
        })
    }

    pub fn id(&self) -> &str {
        &self.known.id
    }

    pub fn holding(&self, uid: &str) -> Option<Object> {
        self.hub.state().get(self.id())?.holding(uid).cloned()
    }

    /// Adds the event in `file`, which has `uid`.
    pub async fn add(&self, uid: &str, file: Component) -> Result<()> {
        match &self.home {
            Home::Server { collection, auth } => {
                let (collection, auth, own) = (collection.clone(), auth.clone(), uid.to_owned());
                let object = blocking(move || {
                    let href = caldav::add(&collection, &auth, &own, &file.written())?;
                    Ok(Object::ics(href, None, &file))
                })
                .await?;
                let href = object.href.clone();
                self.hub.put(self.id(), &href, Some(object)).await?;
                self.read_back(href);
                Ok(())
            }
            Home::Local => {
                let object = Object::ics(uid.to_owned(), None, &file);
                self.hub.put(self.id(), uid, Some(object)).await
            }
        }
    }

    /// The id of the occurrence of the event known by `uid` that starts at `start`.
    pub fn id_at(&self, uid: &str, start: i64) -> String {
        let at = time::instant(start);
        let slot = self
            .holding(uid)
            .and_then(|object| object.parsed)
            .and_then(|file| {
                ics::occurrences(&file, at, at + chrono::Duration::seconds(1))
                    .into_iter()
                    .find(|occurrence| occurrence.uid == uid && occurrence.start == at)
            })
            .and_then(|occurrence| occurrence.slot)
            .map(|slot| slot.timestamp_millis());
        ids::event(self.id(), slot, uid)
    }

    /// Whether what `ask` means is still where it was.
    pub async fn still_has(&self, ask: &Ask<'_>) -> Result<bool> {
        let Some(object) = self.holding(ask.id.uid) else {
            return Ok(false);
        };
        let object = match self.reread(&object.href).await {
            Ok(object) => object,
            Err(error) if matches!(error.downcast_ref(), Some(Error::Gone(_))) => {
                return Ok(false);
            }
            Err(error) => return Err(error),
        };
        Ok(object.parsed.is_some_and(|file| {
            let slot = ask.id.slot.map(time::instant);
            ics::occurrence_at(&file, ask.id.uid, slot).is_some()
        }))
    }

    /// Finds out whether a change the server refused was refused because the
    /// calendar can't be changed anymore, or because Luft isn't allowed to.
    pub async fn explained<T>(&self, done: Result<T>) -> Result<T> {
        let Err(error) = done else { return done };
        if !matches!(error.downcast_ref(), Some(Error::Refused(_))) {
            return Err(error);
        }
        let writable = match &self.home {
            Home::Local => return Err(error),
            Home::Server { collection, auth } => {
                let (collection, auth) = (collection.clone(), auth.clone());
                blocking(move || caldav::writable(&collection, &auth)).await
            }
        };
        match writable {
            Ok(false) => {
                let mut state = self.hub.state();
                if let Some(calendar) = state.get_mut(self.id()) {
                    calendar.known.writable = false;
                }
                self.hub.save_known(&mut state);
                self.hub.changed();
                Err(read_only())
            }
            Err(refused) if matches!(refused.downcast_ref(), Some(Error::Refused(_))) => {
                Err(Error::SignIn("The account doesn't let Luft change events.".to_owned()).into())
            }
            _ => Err(error),
        }
    }

    /// Forgets an event that isn't where it was anymore.
    pub async fn missing<T>(&self, href: &str) -> Result<T> {
        self.hub.put(self.id(), href, None).await?;
        Err(gone())
    }
}
