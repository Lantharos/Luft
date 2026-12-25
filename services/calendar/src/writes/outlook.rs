use anyhow::Result;
use chrono::DateTime;
use luft_calendar::types::{Event, EventDraft, Scope};
use rrule::Tz;

use super::place::Place;
use super::{Ask, change, changed, is_changed};
use crate::bus::Error;
use crate::ics::{self, Change, Component};
use crate::model::events;
use crate::sources::blocking;
use crate::sources::graph::{Graph, Meant, UID};
use crate::store::Data;
use crate::sync;

/// What `ask` means in someone's Outlook.
pub struct Found {
    pub shown: Event,
    pub meant: Meant,
    etag: Option<String>,
    slot: Option<DateTime<Tz>>,
}

impl Found {
    /// Makes the event Microsoft's file holds as `new` says.
    pub fn edit(&self, file: &mut Component, change: &Change, new: &EventDraft) -> Result<()> {
        if self.meant.series {
            ics::change_all(file, UID, self.slot, &self.shown, change, new).map_err(Error::from)?;
        } else {
            ics::change_all(file, UID, None, &self.shown, change, new).map_err(Error::from)?;
        }
        Ok(())
    }

    /// Whether only one occurrence of a series is meant.
    pub fn one(&self) -> bool {
        self.slot.is_some() && !self.meant.series
    }
}

impl Place {
    /// The event `ask` means as Microsoft has it now.
    pub async fn find_outlook(&self, graph: &Graph, remote: &str, ask: &Ask<'_>) -> Result<Found> {
        let (graph, remote, id) = (graph.clone(), remote.to_owned(), ask.id.uid.to_owned());
        let Some(current) = blocking(move || graph.read(&remote, &id)).await? else {
            return self.missing(ask.id.uid).await;
        };
        let Data::Instance(instance) = &current.object.data else {
            return self.missing(ask.id.uid).await;
        };
        let shown = events::from_outlook(&self.known, &current.object.href, instance);
        let series = instance.series.clone().filter(|_| ask.scope == Scope::All);
        let etag = current.object.etag.clone();
        if shown.version != ask.version {
            self.hub
                .put(self.id(), ask.id.uid, Some(current.object))
                .await?;
            return Err(changed());
        }
        Ok(Found {
            shown,
            meant: Meant {
                series: series.is_some(),
                id: series.unwrap_or_else(|| ask.id.uid.to_owned()),
            },
            etag,
            slot: current.slot,
        })
    }

    pub async fn update_outlook(
        &self,
        graph: &Graph,
        remote: &str,
        ask: &Ask<'_>,
        new: &EventDraft,
    ) -> Result<String> {
        let mut again = true;
        loop {
            let found = self.find_outlook(graph, remote, ask).await?;
            let change = change(&found.shown, new, found.one())?;
            if change.is_empty() {
                return Ok(self.id_at(ask.id.uid, new.start));
            }
            let meant = found.meant.clone();
            let (graph, remote, new) = (graph.clone(), remote.to_owned(), new.clone());
            let start = new.start;
            let saved = blocking(move || {
                graph.change(&remote, &found.meant, |file| {
                    found.edit(file, &change, &new)
                })
            })
            .await;
            match saved {
                Err(error) if again && is_changed(&error) => again = false,
                saved => {
                    self.refresh(&meant.id).await;
                    saved?;
                    return Ok(self.id_at(&meant.id, start));
                }
            }
        }
    }

    pub async fn delete_outlook(
        &self,
        graph: &Graph,
        remote: &str,
        ask: &Ask<'_>,
        mut again: bool,
    ) -> Result<()> {
        loop {
            let found = self.find_outlook(graph, remote, ask).await?;
            let (graph, remote, meant) = (graph.clone(), remote.to_owned(), found.meant.clone());
            let etag = found.etag.filter(|_| !meant.series);
            let removed = blocking(move || graph.remove(&remote, &meant.id, etag.as_deref())).await;
            match removed {
                Err(error) if again && is_changed(&error) => again = false,
                Err(error) => return Err(error),
                Ok(()) => {
                    self.hub
                        .put_occurrences(self.id(), &found.meant.id, Vec::new());
                    return Ok(());
                }
            }
        }
    }

    /// Reads an event from Outlook again after it was written, all of its
    /// occurrences when it repeats. The next sync does it if this can't.
    pub async fn refresh(&self, id: &str) {
        let super::place::Home::Graph { graph, remote } = &self.home else {
            return;
        };
        let (graph, remote, wanted) = (graph.clone(), remote.clone(), id.to_owned());
        let (from, to) = sync::kept_for();
        match blocking(move || graph.occurrences(&remote, &wanted, from, to)).await {
            Ok(objects) => self.hub.put_occurrences(self.id(), id, objects),
            Err(error) => {
                eprintln!("Couldn't read a saved event again: {error:#}");
                self.hub.poke.notify_one();
            }
        }
    }
}
