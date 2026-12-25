use std::sync::Arc;

use anyhow::Result;
use url::Url;

use super::{Ask, gone, read_only};
use crate::bus::Error;
use crate::hub::Hub;
use crate::ics::{self, Component, time};
use crate::model::{Known, Origin, ids};
use crate::sources::graph::{Copied, Graph};
use crate::sources::http::Auth;
use crate::sources::{Reach, blocking, caldav};
use crate::store::{Data, Object};

/// Where a calendar's events are written.
#[derive(Clone)]
pub enum Home {
    Local,
    Server { collection: Url, auth: Auth },
    Graph { graph: Graph, remote: String },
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
            Origin::Account {
                account, remote, ..
            } => match hub.reach(account).await? {
                Reach::Caldav { auth, .. } => Home::Server {
                    collection: Url::parse(remote)?,
                    auth,
                },
                Reach::Graph(graph) => Home::Graph {
                    graph,
                    remote: remote.clone(),
                },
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

    /// Adds the event in `file`, with what `copied` knows of it when it came
    /// from Outlook, and returns what the calendar knows it by.
    pub async fn add(
        &self,
        uid: &str,
        file: Component,
        copied: Option<Arc<Copied>>,
    ) -> Result<String> {
        match &self.home {
            Home::Graph { graph, remote } => {
                let (graph, remote, request) = (graph.clone(), remote.clone(), uid.to_owned());
                let id = blocking(move || graph.add(&remote, &file, copied.as_deref(), &request))
                    .await?;
                self.refresh(&id).await;
                Ok(id)
            }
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
                Ok(uid.to_owned())
            }
            Home::Local => {
                let object = Object::ics(uid.to_owned(), None, &file);
                self.hub.put(self.id(), uid, Some(object)).await?;
                Ok(uid.to_owned())
            }
        }
    }

    /// The id of the occurrence of the event known by `uid` that starts at `start`.
    pub fn id_at(&self, uid: &str, start: i64) -> String {
        let state = self.hub.state();
        let objects = state
            .get(self.id())
            .map(|calendar| calendar.contents.objects.as_slice())
            .unwrap_or_default();
        let at = time::instant(start);
        let found = objects.iter().find_map(|object| match &object.data {
            Data::Instance(own) => {
                let of_it = object.href == uid || own.series.as_deref() == Some(uid);
                (of_it && own.start == start).then(|| ids::event(self.id(), None, &object.href))
            }
            Data::Ics { .. } if object.uid() == Some(uid) => ics::occurrences(
                object.parsed.as_ref()?,
                at,
                at + chrono::Duration::seconds(1),
            )
            .into_iter()
            .find(|occurrence| occurrence.uid == uid && occurrence.start == at)
            .map(|occurrence| {
                let slot = occurrence.slot.map(|slot| slot.timestamp_millis());
                ids::event(self.id(), slot, uid)
            }),
            Data::Ics { .. } => None,
        });
        found.unwrap_or_else(|| ids::event(self.id(), None, uid))
    }

    /// Deletes what `ask` means, trying again when only something nobody was
    /// shown changed on the server and `again` allows it. In Outlook that's
    /// also told by the `etag` it had, if that's known.
    pub async fn delete(&self, ask: &Ask<'_>, again: bool, etag: Option<&str>) -> Result<()> {
        let deleted = match &self.home {
            Home::Graph { graph, remote } => {
                self.delete_outlook(graph, remote, ask, again, etag).await
            }
            _ => self.delete_file(ask, again).await,
        };
        self.explained(deleted).await
    }

    /// Whether what `ask` means is still where it was.
    pub async fn still_has(&self, ask: &Ask<'_>) -> Result<bool> {
        match &self.home {
            Home::Graph { graph, remote } => {
                let (graph, remote, id) = (graph.clone(), remote.clone(), ask.id.uid.to_owned());
                Ok(blocking(move || graph.read(&remote, &id)).await?.is_some())
            }
            _ => {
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
        }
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
            Home::Graph { graph, remote } => {
                let (graph, remote) = (graph.clone(), remote.clone());
                blocking(move || graph.writable(&remote)).await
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
