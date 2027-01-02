//! Pictures of what the machines show, and of what they showed in their snapshots.

use std::cell::RefCell;
use std::collections::BTreeSet;

use adler::{App, Image, State, Topic, Type, command};
use luft_machines::client::{self, Refused};
use serde::{Deserialize, Serialize};

/// The machines that have a picture, which is the frame `machine:` with their id.
pub static PICTURED: Topic<BTreeSet<String>> = Topic::new("pictured").from_setup();
/// The snapshot whose whole screen is there, which is the frame `looked:` with its key.
pub static LOOKED: Topic<Option<Look>> = Topic::new("looked").from_setup();

/// A snapshot that fills the window.
#[derive(Clone, PartialEq, Deserialize, Serialize, Type)]
pub struct Look {
    machine: String,
    snapshot: String,
}

/// The snapshots of one machine whose pictures are on the screen.
#[derive(Default, Deserialize, Type)]
pub struct Shown {
    machine: String,
    snapshots: BTreeSet<String>,
}

pub struct Pictures {
    app: App,
    pictured: RefCell<BTreeSet<String>>,
    shown: RefCell<Shown>,
    look: RefCell<Option<Look>>,
}

async fn decode(png: Result<Vec<u8>, Refused>) -> Option<Image> {
    let png = png.ok().filter(|png| !png.is_empty())?;
    adler::blocking(move || Image::decode(&png).ok()).await
}

fn snapshot_frame(machine: &str, snapshot: &str) -> String {
    format!("snapshot:{machine}/{snapshot}")
}

fn looked_frame(Look { machine, snapshot }: &Look) -> String {
    format!("looked:{machine}/{snapshot}")
}

impl Pictures {
    pub fn new(app: &App) -> Self {
        app.send(&PICTURED, &BTreeSet::new());
        app.send(&LOOKED, &None);
        Self {
            app: app.clone(),
            pictured: RefCell::default(),
            shown: RefCell::default(),
            look: RefCell::default(),
        }
    }

    fn keep(&self, id: &str, image: Option<Image>) {
        let mut pictured = self.pictured.borrow_mut();
        let changed = if image.is_some() {
            pictured.insert(id.to_owned())
        } else {
            pictured.remove(id)
        };
        self.app.frame(format!("machine:{id}"), image);
        if changed {
            self.app.send(&PICTURED, &pictured);
        }
    }

    /// Lets go of the picture of a machine that is gone.
    pub fn forget(&self, id: &str) {
        self.keep(id, None);
    }
}

/// Loads the picture of what a machine shows, or showed last.
pub fn refresh(pictures: &State<Pictures>, id: &str) {
    let (pictures, id) = (pictures.clone(), id.to_owned());
    adler::spawn(async move {
        if let Some(image) = decode(client::thumbnail(&id).await).await {
            pictures.keep(&id, Some(image));
        }
    });
}

/// Loads the pictures of the snapshots that are on the screen, and lets go of the others.
#[command]
pub fn load_snapshots(pictures: State<Pictures>, wanted: Shown) {
    let before = pictures.shown.replace(wanted);
    let shown = pictures.shown.borrow();
    let same = shown.machine == before.machine;
    for gone in &before.snapshots {
        if !same || !shown.snapshots.contains(gone) {
            pictures
                .app
                .frame(snapshot_frame(&before.machine, gone), None);
        }
    }
    for new in &shown.snapshots {
        if same && before.snapshots.contains(new) {
            continue;
        }
        let (pictures, machine, snapshot) = (pictures.clone(), shown.machine.clone(), new.clone());
        adler::spawn(async move {
            let image = decode(client::snapshot_picture(&machine, &snapshot).await).await;
            let shown = pictures.shown.borrow();
            if image.is_some() && shown.machine == machine && shown.snapshots.contains(&snapshot) {
                pictures
                    .app
                    .frame(snapshot_frame(&machine, &snapshot), image);
            }
        });
    }
}

/// Loads the whole screen of a snapshot, and lets go of the one before.
#[command]
pub async fn look_at(pictures: State<Pictures>, look: Option<Look>) {
    let before = pictures.look.replace(look.clone());
    pictures.app.send(&LOOKED, &None);
    if let Some(before) = before {
        pictures.app.frame(looked_frame(&before), None);
    }
    let Some(look) = look else { return };
    let image = decode(client::snapshot_screen(&look.machine, &look.snapshot).await).await;
    if image.is_some() && pictures.look.borrow().as_ref() == Some(&look) {
        pictures.app.frame(looked_frame(&look), image);
        pictures.app.send(&LOOKED, &Some(look));
    }
}
