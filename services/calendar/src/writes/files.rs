use anyhow::{Context, Result, bail};
use chrono::DateTime;
use luft_calendar::types::{Event, EventDraft, Repeat, Scope};
use rrule::Tz;

use super::place::{Home, Place};
use super::{Ask, change, changed, gone, is_changed};
use crate::bus::Error;
use crate::ics::{self, Component, time};
use crate::model::{events, ids};
use crate::sources::{blocking, caldav};
use crate::store::Object;

/// What's to become of an event's file.
enum Outcome {
    Same,
    Changed(Component),
    Deleted,
}

/// What `ask` means in an event's file.
#[derive(Clone)]
pub struct Found {
    pub object: Object,
    pub file: Component,
    pub shown: Event,
    pub slot: Option<DateTime<Tz>>,
    /// Whether only the occurrence in `slot` is meant.
    pub one: bool,
}

impl Place {
    /// The file with the event `ask` means as the server last had it.
    pub async fn find(&self, ask: &Ask<'_>) -> Result<Found> {
        let object = self.holding(ask.id.uid).ok_or_else(gone)?;
        let object = match &self.home {
            Home::Server { .. } if object.etag.is_none() => self.reread(&object.href).await?,
            _ => object,
        };
        self.found(object, ask)
    }

    fn found(&self, object: Object, ask: &Ask<'_>) -> Result<Found> {
        let file = object
            .parsed
            .clone()
            .context("That event can't be changed")?;
        let slot = ask.id.slot.map(time::instant);
        let occurrence = ics::occurrence_at(&file, ask.id.uid, slot).ok_or_else(gone)?;
        let shown = events::from_file(&self.known, &file, occurrence);
        if shown.version != ask.version {
            self.hub.changed();
            return Err(changed());
        }
        if slot.is_none() && ask.scope == Scope::One && shown.repeat != Repeat::Never {
            bail!(Error::Unreadable(
                "That event repeats in a way that can't be read.".to_owned()
            ));
        }
        Ok(Found {
            one: slot.is_some() && (ask.scope == Scope::One || shown.repeat == Repeat::Never),
            object,
            file,
            shown,
            slot,
        })
    }

    /// Reads an event's file from its server again.
    pub async fn reread(&self, href: &str) -> Result<Object> {
        let Home::Server { collection, auth } = &self.home else {
            return self.holding(href).ok_or_else(gone);
        };
        let (collection, auth, wanted) = (collection.clone(), auth.clone(), href.to_owned());
        match blocking(move || caldav::read(&collection, &auth, &wanted)).await? {
            Some(object) => {
                self.hub.put(self.id(), href, Some(object.clone())).await?;
                Ok(object)
            }
            None => self.missing(href).await,
        }
    }

    /// Gets what the server made of a file it was just given, such as links it
    /// added, and the tag to change it by the next time.
    pub fn read_back(&self, href: String) {
        let place = self.clone();
        tokio::spawn(async move {
            let _writing = place.hub.writing.lock().await;
            let unread = place
                .holding(&href)
                .is_some_and(|object| object.etag.is_none());
            if unread && let Err(error) = place.reread(&href).await {
                eprintln!("Couldn't read a saved event again: {error:#}");
            }
        });
    }

    /// Rewrites the file with the event `ask` means as `edit` says. When the
    /// server's copy changed meanwhile in a way nobody was shown, it's done
    /// again on that copy if `again` allows it.
    async fn rewrite(
        &self,
        ask: &Ask<'_>,
        mut again: bool,
        edit: impl Fn(Found) -> Result<Outcome>,
    ) -> Result<()> {
        let mut found = self.find(ask).await?;
        loop {
            let object = found.object.clone();
            let saved = match edit(found)? {
                Outcome::Same => return Ok(()),
                Outcome::Changed(file) => self.save(&object, Some(file)).await,
                Outcome::Deleted => self.save(&object, None).await,
            };
            match saved {
                Err(error) if again && is_changed(&error) => {
                    again = false;
                    found = self.found(self.reread(&object.href).await?, ask)?;
                }
                saved => return saved,
            }
        }
    }

    async fn save(&self, object: &Object, file: Option<Component>) -> Result<()> {
        let href = object.href.clone();
        if let Home::Server { collection, auth } = &self.home {
            let (collection, auth) = (collection.clone(), auth.clone());
            let (href, etag) = (href.clone(), object.etag.clone());
            let text = file.as_ref().map(Component::written);
            blocking(move || match text {
                Some(text) => caldav::replace(&collection, &auth, &href, etag.as_deref(), &text),
                None => caldav::delete(&collection, &auth, &href, etag.as_deref()),
            })
            .await?;
        }
        let kept = file.map(|file| Object::ics(href.clone(), None, &file));
        let reads_back = kept.is_some() && matches!(self.home, Home::Server { .. });
        self.hub.put(self.id(), &href, kept).await?;
        if reads_back {
            self.read_back(href);
        }
        Ok(())
    }

    pub async fn update_file(&self, ask: &Ask<'_>, new: &EventDraft) -> Result<String> {
        self.rewrite(ask, true, |mut found| {
            let change = change(&found.shown, new, found.one)?;
            if change.is_empty() {
                return Ok(Outcome::Same);
            }
            edit(&mut found, &change, new)?;
            Ok(Outcome::Changed(found.file))
        })
        .await?;
        Ok(match ask.id.slot {
            Some(slot) if ask.scope == Scope::One => ids::event(self.id(), Some(slot), ask.id.uid),
            _ => self.id_at(ask.id.uid, new.start),
        })
    }

    pub async fn delete_file(&self, ask: &Ask<'_>, again: bool) -> Result<()> {
        self.rewrite(ask, again, |mut found| {
            let left = match found.slot {
                Some(slot) if found.one => ics::exclude(&mut found.file, ask.id.uid, slot),
                _ => false,
            };
            Ok(if left {
                Outcome::Changed(found.file)
            } else {
                Outcome::Deleted
            })
        })
        .await
    }

    /// Removes an event that was only just added, as if it never was.
    pub async fn take_back(&self, uid: &str) -> Result<()> {
        match &self.home {
            Home::Graph { graph, remote } => {
                let (graph, remote, id) = (graph.clone(), remote.clone(), uid.to_owned());
                blocking(move || graph.remove(&remote, &id, None)).await?;
                self.hub.put_occurrences(self.id(), uid, Vec::new());
                Ok(())
            }
            _ => match self.holding(uid) {
                Some(object) => {
                    self.save(
                        &Object {
                            etag: None,
                            ..object
                        },
                        None,
                    )
                    .await
                }
                None => Ok(()),
            },
        }
    }
}

/// Makes the event found in a file as `new` says.
pub fn edit(found: &mut Found, change: &ics::Change, new: &EventDraft) -> Result<()> {
    let uid = found.object.uid().ok_or_else(gone)?;
    if found.one {
        ics::change_one(&mut found.file, uid, found.slot, change, new);
    } else {
        ics::change_all(&mut found.file, uid, found.slot, &found.shown, change, new)
            .map_err(Error::from)?;
    }
    Ok(())
}
