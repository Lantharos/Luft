use luft_app::dbus::{self, objects};

use super::snapshot::{self, Drive, Snapshot};
use super::{ROOT, SERVICE, volumes::Segment};
use crate::actions::plan::moving::{self, InterruptedMove};

/// Which partitions there are and how large, as what other systems are found by.
type Layout = Vec<(String, u64)>;

/// The drives as they are now.
pub struct Change {
    pub drives: Vec<Drive>,
    /// The moves that can be finished, when partitions came, went or got another size.
    pub rearranged: Option<Vec<InterruptedMove>>,
}

/// Tells about the drives now, and again whenever something changes.
pub async fn watch(told: impl Fn(Change)) -> Result<(), String> {
    let mut changes = objects::signals(dbus::system().await?, SERVICE, ROOT).await?;
    let mut last = Layout::new();
    loop {
        if let Ok(objects) = super::objects().await {
            let snapshot = snapshot::build(&objects);
            let now = layout_of(&snapshot);
            let rearranged = (now != last).then(|| moving::interrupted(&objects));
            last = now;
            told(Change {
                drives: snapshot.drives,
                rearranged,
            });
        }
        if !objects::settle(&mut changes).await {
            return Ok(());
        }
    }
}

/// The drives as they are now, with how full they are, which UDisks doesn't notice changing.
pub async fn drives() -> Result<Vec<Drive>, String> {
    Ok(snapshot::build(&super::objects().await?).drives)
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
