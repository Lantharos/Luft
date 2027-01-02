use std::path::{Path, PathBuf};

use serde::Serialize;
use specta::Type;

use crate::images::ChosenImage;
use crate::udisks;
use crate::udisks::snapshot::{self, Drive, Snapshot};
use crate::udisks::volumes::{Segment, Volume};

/// A drive, or a partition on it.
#[derive(Serialize, Clone, Type)]
pub struct Target {
    drive: String,
    block: Option<String>,
}

/// What Disks was opened to show.
#[derive(Serialize, Type)]
pub struct Opened {
    target: Option<Target>,
    image: Option<ChosenImage>,
    /// The folder to measure.
    space: Option<PathBuf>,
    /// The other system to remove.
    system: Option<String>,
    /// Whether to give free space to Luft.
    luft: bool,
}

const SPACE: &str = "disks-space://";
const SYSTEM: &str = "disks-system://";
const LUFT: &str = "disks-luft:";

/// What the files and links that Disks was opened with are about.
pub async fn opened_with(files: &[PathBuf], links: &[String]) -> Result<Opened, String> {
    let snapshot = snapshot::build(&udisks::objects().await?);
    let after = |start: &str| links.iter().find_map(|link| link.strip_prefix(start));
    let image = files.iter().find(|path| ChosenImage::is_image(path));
    Ok(Opened {
        system: after(SYSTEM).map(str::to_owned),
        luft: after(LUFT).is_some(),
        space: after(SPACE)
            .and_then(|folder| luft_app::portal::uri_path(&format!("file://{folder}"))),
        image: image.and_then(|path| ChosenImage::read(path).ok()),
        target: files
            .iter()
            .filter(|path| !ChosenImage::is_image(path))
            .find_map(|path| locate(path, &snapshot)),
    })
}

fn locate(path: &Path, snapshot: &Snapshot) -> Option<Target> {
    let device = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
    let mut best: Option<(usize, Target)> = None;
    for drive in &snapshot.drives {
        if Path::new(&drive.device) == path || Path::new(&drive.device) == device {
            return Some(Target {
                drive: drive.id.clone(),
                block: None,
            });
        }
        for (outer, volume) in volumes(drive) {
            let target = || Target {
                drive: drive.id.clone(),
                block: Some(outer.block.clone()),
            };
            if Path::new(&volume.device) == path {
                return Some(target());
            }
            for point in &volume.mount_points {
                let depth = point.len();
                if path.starts_with(point)
                    && best.as_ref().is_none_or(|(longest, _)| depth > *longest)
                {
                    best = Some((depth, target()));
                }
            }
        }
    }
    best.map(|(_, target)| target)
}

fn volumes(drive: &Drive) -> impl Iterator<Item = (&Volume, &Volume)> {
    drive
        .segments
        .iter()
        .filter_map(|segment| match segment {
            Segment::Volume(volume) => Some(volume.as_ref()),
            Segment::Free { .. } => None,
        })
        .flat_map(|volume| {
            let cleartext = volume
                .encryption
                .as_ref()
                .and_then(|encryption| encryption.cleartext.as_deref());
            std::iter::once((volume, volume)).chain(cleartext.map(|inner| (volume, inner)))
        })
}
