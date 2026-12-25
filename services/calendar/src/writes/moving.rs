use std::sync::Arc;

use anyhow::{Result, bail};
use luft_calendar::types::{Access, EventDraft, Repeat};

use super::place::{Home, Place};
use super::{Ask, change, files, read_only};
use crate::bus::Error;
use crate::ics::{self, Component};
use crate::model::{Origin, events, ids};
use crate::sources::graph::Copied;
use crate::sources::{blocking, caldav};
use crate::store::Object;

/// An event taken out of its calendar, changed already.
struct Taken {
    file: Component,
    copied: Option<Arc<Copied>>,
    /// The tag it had in Outlook.
    etag: Option<String>,
}

fn has_guests(place: &Place, file: &Component) -> bool {
    file.events()
        .any(|event| ics::has_guests(event, &place.known.addresses))
}

/// Moves the event `ask` means from one calendar to another, changed as `new`
/// says. It's added to the other calendar before it's deleted here, so when
/// something fails on the way it's still in one of them.
pub async fn between(from: &Place, to: &Place, ask: &Ask<'_>, new: &EventDraft) -> Result<String> {
    if let (
        Home::Server { .. },
        Home::Server { .. },
        Origin::Account { account: old, .. },
        Origin::Account {
            account: new_one, ..
        },
    ) = (&from.home, &to.home, &from.known.origin, &to.known.origin)
        && old == new_one
    {
        let found = from.find(ask).await?;
        if !found.one && has_guests(from, &found.file) {
            return with_guests(from, to, ask, found, new).await;
        }
    }
    let uid = ids::random();
    let Taken {
        mut file,
        copied,
        etag,
    } = take(from, to, ask, new).await?;
    ics::adopt(&mut file, &uid);
    let added = to.add(&uid, file, copied).await;
    let added = to.explained(added).await?;
    if let Err(error) = from.delete(ask, false, etag.as_deref()).await {
        match from.still_has(ask).await {
            Ok(false) => {}
            Ok(true) => {
                if let Err(left) = to.take_back(&added).await {
                    eprintln!("Couldn't take back an event that didn't move: {left:#}");
                }
                return Err(error);
            }
            Err(_) => return Err(error),
        }
    }
    Ok(to.id_at(&added, new.start))
}

async fn take(from: &Place, to: &Place, ask: &Ask<'_>, new: &EventDraft) -> Result<Taken> {
    let Home::Graph { graph, remote } = &from.home else {
        let mut found = from.find(ask).await?;
        if found.shown.access != Access::Full {
            return Err(read_only());
        }
        if has_guests(from, &found.file) {
            bail!(Error::Unmovable(
                "An event with guests stays in its account.".to_owned()
            ));
        }
        let change = change(&found.shown, new, found.one)?;
        if let Some(slot) = found.slot.filter(|_| found.one)
            && let Some(alone) = ics::detach(&found.file, ask.id.uid, slot)
        {
            found.file = alone;
            found.slot = None;
            found.shown.repeat = Repeat::Never;
        }
        files::edit(&mut found, &change, new)?;
        return Ok(Taken {
            file: found.file,
            copied: None,
            etag: None,
        });
    };
    let found = from.find_outlook(graph, remote, ask).await?;
    if found.shown.access != Access::Full {
        return Err(read_only());
    }
    let change = change(&found.shown, new, found.one())?;
    let to_outlook = matches!(to.home, Home::Graph { .. });
    let (graph, remote, new) = (graph.clone(), remote.clone(), new.clone());
    blocking(move || {
        let mut copied = graph.copy(&remote, &found.meant, to_outlook)?;
        found.edit(&mut copied.file, &change, &new)?;
        let etag = copied.etag();
        Ok(if to_outlook {
            Taken {
                file: copied.file.clone(),
                copied: Some(Arc::new(copied)),
                etag,
            }
        } else {
            Taken {
                file: copied.file_elsewhere(),
                copied: None,
                etag,
            }
        })
    })
    .await
}

/// Moves an event other people take part in within its account, which only the
/// server can do without telling them it was called off.
async fn with_guests(
    from: &Place,
    to: &Place,
    ask: &Ask<'_>,
    found: files::Found,
    new: &EventDraft,
) -> Result<String> {
    if found.shown.access != Access::Full {
        return Err(read_only());
    }
    let (
        Home::Server { collection, auth },
        Home::Server {
            collection: target, ..
        },
    ) = (&from.home, &to.home)
    else {
        return Err(read_only());
    };
    let change = change(&found.shown, new, false)?;
    files::edit(&mut found.clone(), &change, new)?;
    let (collection, auth, target) = (collection.clone(), auth.clone(), target.clone());
    let object = found.object.clone();
    let href = blocking(move || {
        caldav::relocate(
            &collection,
            &auth,
            &object.href,
            object.etag.as_deref(),
            &target,
        )
    })
    .await;
    let href = from.explained(href).await?;
    let moved = Object::ics(href.clone(), None, &found.file);
    to.hub.put(to.id(), &href, Some(moved)).await?;
    from.hub.put(from.id(), &found.object.href, None).await?;
    let Some(occurrence) = ics::occurrence_at(&found.file, ask.id.uid, found.slot) else {
        return Ok(to.id_at(ask.id.uid, new.start));
    };
    let version = events::from_file(&to.known, &found.file, occurrence).version;
    let there = Ask {
        id: ids::EventId {
            calendar: to.id(),
            slot: ask.id.slot,
            uid: ask.id.uid,
        },
        version: &version,
        scope: ask.scope,
    };
    let updated = to.update_file(&there, new).await;
    to.explained(updated).await
}
