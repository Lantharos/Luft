use std::collections::BTreeMap;
use std::collections::btree_map::Entry;
use std::path::Path;

use luft_app::dbus::{self, objects};
use luft_disks::mounting;
use luft_disks::udisks::snapshot::{self, Drive, Kind};
use luft_disks::udisks::volumes::{Segment, Volume};
use luft_disks::udisks::{self, FILESYSTEM, Options, ROOT, SERVICE};
use luft_organization::{Enrollment, STICK_ENROLLMENT};
use tokio::sync::Mutex;
use zbus::Variant;

use crate::{Joining, Stick};

const LIVE_MEDIUM: &str = "/run/initramfs";
const FILE_SYSTEM: &str = "filesystem";

/// What each stick's file system held when it was first seen, so a stick is mounted to look
/// only once, however often UDisks reports changes.
static SEEN: Mutex<BTreeMap<String, Option<Stick>>> = Mutex::const_new(BTreeMap::new());

fn volumes(drive: &Drive) -> impl Iterator<Item = &Volume> {
    drive.segments.iter().filter_map(|segment| match segment {
        Segment::Volume(volume) => Some(volume.as_ref()),
        Segment::Free { .. } => None,
    })
}

fn plugged_in(drive: &Drive) -> bool {
    (drive.removable || matches!(drive.kind, Kind::Usb | Kind::Card))
        && !drive.system
        && !volumes(drive).any(|volume| {
            volume
                .mount_points
                .iter()
                .any(|point| point.starts_with(LIVE_MEDIUM))
        })
}

fn seen_as(volume: &Volume) -> String {
    format!("{} {}", volume.block, volume.uuid)
}

async fn mount_read_only(block: &str) -> Result<String, String> {
    let options: Options = [("options", Variant::from("ro"))].into_iter().collect();
    udisks::call(block, FILESYSTEM, "Mount", &(options,)).await
}

async fn read(volume: &Volume) -> Option<Stick> {
    let (folder, mounted_here) = match volume.mount_points.first() {
        Some(point) => (point.clone(), false),
        None => (mount_read_only(&volume.block).await.ok()?, true),
    };
    let text = tokio::fs::read_to_string(Path::new(&folder).join(STICK_ENROLLMENT)).await;
    if mounted_here && let Err(error) = mounting::unmount(&volume.block).await {
        eprintln!("{} couldn't be unmounted: {error}", volume.block);
    }
    Some(match Enrollment::read(&text.ok()?) {
        Ok(enrollment) => Stick::Valid(Box::new(Joining::from(enrollment))),
        Err(error) => Stick::Invalid {
            problem: error.to_string(),
        },
    })
}

/// The enrollment file on a plugged-in stick, if any holds one: a valid one first.
pub async fn find() -> Result<Option<Stick>, String> {
    let snapshot = snapshot::build(&udisks::objects().await?);
    let candidates: Vec<&Volume> = snapshot
        .drives
        .iter()
        .filter(|drive| plugged_in(drive))
        .flat_map(volumes)
        .filter(|volume| volume.usage == FILE_SYSTEM)
        .collect();
    let mut seen = SEEN.lock().await;
    seen.retain(|key, _| candidates.iter().any(|volume| seen_as(volume) == *key));
    for volume in candidates {
        if let Entry::Vacant(unseen) = seen.entry(seen_as(volume)) {
            unseen.insert(read(volume).await);
        }
    }
    let mut found = seen.values().flatten();
    Ok(found
        .clone()
        .find(|stick| matches!(stick, Stick::Valid(_)))
        .or_else(|| found.next())
        .cloned())
}

pub async fn watch(emit: impl Fn(Option<Stick>)) {
    let Ok(connection) = dbus::system().await else {
        return;
    };
    let Ok(mut changes) = objects::signals(connection, SERVICE, ROOT).await else {
        return;
    };
    let mut shown = None;
    while objects::settle(&mut changes).await {
        if let Ok(found) = find().await
            && found != shown
        {
            shown = found.clone();
            emit(found);
        }
    }
}
