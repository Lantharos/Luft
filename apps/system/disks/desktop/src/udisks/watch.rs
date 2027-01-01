use luft_app::dbus::{self, objects, objects::Objects};
use luft_disks::systems;
use tokio::sync::watch;

use super::snapshot::{self, Snapshot};
use super::{ROOT, SERVICE, volumes::Segment};
use crate::actions::formatting;
use crate::actions::plan::moving;
use crate::events::{Event, Events};

/// Which partitions there are and how large, as what other systems are found by.
type Layout = Vec<(String, u64)>;

pub fn start(events: Events) {
    let (layout, changed) = watch::channel(Layout::new());
    luft_app::spawn(find_systems(events.clone(), changed));
    luft_app::spawn(find_formats(events.clone()));
    luft_app::spawn(async move {
        if let Err(error) = follow(&events, layout).await {
            eprintln!("disks: {error}");
        }
    });
}

async fn follow(events: &Events, layout: watch::Sender<Layout>) -> Result<(), String> {
    let mut changes = objects::signals(dbus::system().await?, SERVICE, ROOT).await?;
    loop {
        if let Ok(objects) = super::objects().await {
            report(events, &layout, &objects);
        }
        if !objects::settle(&mut changes).await {
            return Ok(());
        }
    }
}

/// Tells how full each drive is now, which UDisks doesn't notice changing.
pub async fn measure(events: &Events) {
    if let Ok(objects) = super::objects().await {
        events.emit(Event::Drives(snapshot::build(&objects)));
    }
}

fn report(events: &Events, layout: &watch::Sender<Layout>, objects: &Objects) {
    let snapshot = snapshot::build(objects);
    let now = layout_of(&snapshot);
    events.emit(Event::Drives(snapshot));
    let rearranged = layout.send_if_modified(|last| {
        let differs = *last != now;
        *last = now;
        differs
    });
    if rearranged {
        events.emit(Event::Interrupted(moving::interrupted(objects)));
    }
}

fn layout_of(snapshot: &Snapshot) -> Layout {
    let volumes = snapshot.drives.iter().flat_map(|drive| &drive.segments);
    volumes
        .filter_map(|segment| match segment {
            Segment::Volume(volume) => Some((volume.block.clone(), volume.size)),
            Segment::Free { .. } => None,
        })
        .collect()
}

async fn find_formats(events: Events) {
    events.emit(Event::Formats(formatting::supported().await));
}

async fn find_systems(events: Events, mut layout: watch::Receiver<Layout>) {
    while layout.changed().await.is_ok() {
        match systems::find().await {
            Ok(systems) => events.emit(Event::Systems(systems)),
            Err(error) => eprintln!("disks: {error}"),
        }
    }
}
