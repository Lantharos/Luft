//! The machines as the interface sees them: what changes as it changes, and pictures of their
//! screens.

use std::collections::BTreeSet;
use std::pin::pin;
use std::sync::{Arc, Mutex};

use adler::shell::Image;
use futures_util::StreamExt;
use luft_machines::client::{self, Refused, Signal};
use luft_machines::types::{Machine, State};
use serde::Deserialize;

use crate::Sender;

/// The snapshots of one machine whose pictures are on the screen.
#[derive(Default, Deserialize)]
pub struct Snapshots {
    machine: String,
    ids: BTreeSet<String>,
}

#[derive(Clone)]
pub struct Library(Arc<Shared>);

struct Shared {
    out: Sender,
    /// The one machine the window is for, or all of them.
    only: Option<String>,
    pictured: Mutex<BTreeSet<String>>,
    snapshots: Mutex<Snapshots>,
    /// The snapshot that fills the window, as `machine/snapshot`.
    looked: Mutex<Option<String>>,
}

async fn decode(png: Result<Vec<u8>, Refused>) -> Option<Image> {
    let png = png.ok().filter(|png| !png.is_empty())?;
    tokio::task::spawn_blocking(move || Image::decode(&png).ok())
        .await
        .ok()?
}

fn snapshot_frame(machine: &str, snapshot: &str) -> String {
    format!("snapshot:{machine}/{snapshot}")
}

impl Library {
    pub fn follow(out: Sender, only: Option<String>) -> Self {
        let library = Self(Arc::new(Shared {
            out,
            only,
            pictured: Mutex::default(),
            snapshots: Mutex::default(),
            looked: Mutex::default(),
        }));
        library.start();
        library
    }

    pub fn start(&self) {
        let library = self.clone();
        luft_app::spawn(async move {
            if let Err(refused) = library.run().await {
                library.0.out.send("terrarium.failed", &refused.to_string());
            }
        });
    }

    fn shows(&self, id: &str) -> bool {
        self.0.only.as_deref().is_none_or(|only| only == id)
    }

    async fn run(&self) -> Result<(), Refused> {
        let mut signals = pin!(client::signals().await?);
        let mut machines = client::machines().await?;
        machines.retain(|machine| self.shows(&machine.id));
        machines.sort_by_key(|machine| machine.created);
        self.0.out.send("terrarium.failed", &None::<String>);
        self.0.out.send("terrarium.machines", &machines);
        let mut asleep = BTreeSet::new();
        for Machine { id, state, .. } in machines {
            if state == State::Asleep {
                asleep.insert(id.clone());
            }
            self.picture(id);
        }
        while let Some(signal) = signals.next().await {
            match signal {
                Signal::Changed(machine) if self.shows(&machine.id) => {
                    let fell_asleep = machine.state == State::Asleep;
                    if fell_asleep != asleep.contains(&machine.id) {
                        if fell_asleep {
                            asleep.insert(machine.id.clone());
                            self.picture(machine.id.clone());
                        } else {
                            asleep.remove(&machine.id);
                        }
                    }
                    self.0.out.send("terrarium.changed", &machine);
                }
                Signal::Removed(id) if self.shows(&id) => {
                    asleep.remove(&id);
                    self.keep(&id, None);
                    self.0.out.send("terrarium.removed", &id);
                }
                Signal::Thumbnail(id) if self.shows(&id) => self.picture(id),
                _ => {}
            }
        }
        Ok(())
    }

    fn picture(&self, id: String) {
        let library = self.clone();
        luft_app::spawn(async move {
            if let Some(image) = decode(client::thumbnail(&id).await).await {
                library.keep(&id, Some(image));
            }
        });
    }

    fn keep(&self, id: &str, image: Option<Image>) {
        let mut pictured = self.0.pictured.lock().unwrap();
        let changed = if image.is_some() {
            pictured.insert(id.to_owned())
        } else {
            pictured.remove(id)
        };
        self.0.out.frame(format!("machine:{id}"), image);
        if changed {
            self.0.out.send("terrarium.pictures", &*pictured);
        }
    }

    /// Loads the pictures of the snapshots that are looked at, and lets go of the others.
    pub fn show_snapshots(&self, wanted: Snapshots) {
        let mut shown = self.0.snapshots.lock().unwrap();
        let same = shown.machine == wanted.machine;
        for gone in shown
            .ids
            .iter()
            .filter(|id| !same || !wanted.ids.contains(*id))
        {
            self.0.out.frame(snapshot_frame(&shown.machine, gone), None);
        }
        for new in wanted
            .ids
            .iter()
            .filter(|id| !same || !shown.ids.contains(*id))
        {
            let (library, machine, snapshot) = (self.clone(), wanted.machine.clone(), new.clone());
            luft_app::spawn(async move {
                let image = decode(client::snapshot_picture(&machine, &snapshot).await).await;
                let shown = library.0.snapshots.lock().unwrap();
                if image.is_some() && shown.machine == machine && shown.ids.contains(&snapshot) {
                    library
                        .0
                        .out
                        .frame(snapshot_frame(&machine, &snapshot), image);
                }
            });
        }
        *shown = wanted;
    }

    /// Loads the whole screen of the snapshot that's looked at, and lets go of the one before.
    pub fn look_at(&self, wanted: Option<String>) {
        let before = std::mem::replace(&mut *self.0.looked.lock().unwrap(), wanted.clone());
        self.0.out.send("terrarium.looked", &None::<String>);
        if let Some(before) = before {
            self.0.out.frame(format!("looked:{before}"), None);
        }
        let Some(wanted) = wanted else { return };
        let library = self.clone();
        luft_app::spawn(async move {
            let Some((machine, snapshot)) = wanted.split_once('/') else {
                return;
            };
            let image = decode(client::snapshot_screen(machine, snapshot).await).await;
            let looked = library.0.looked.lock().unwrap();
            if image.is_some() && looked.as_ref() == Some(&wanted) {
                library.0.out.frame(format!("looked:{wanted}"), image);
                library.0.out.send("terrarium.looked", &wanted);
            }
        });
    }
}
