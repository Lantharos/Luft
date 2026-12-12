//! The graphics cards a machine can draw with: any render node for its
//! display, and a real card for accelerated graphics through Venus.

use std::fs;
use std::path::{Path, PathBuf};

const DRM: &str = "/sys/class/drm";
const SOFTWARE_DRIVERS: [&str; 3] = ["vgem", "virtio_gpu", "vkms"];

pub struct RenderNode {
    pub path: PathBuf,
    /// Whether it's a real graphics card rather than one drawn in software.
    pub hardware: bool,
}

fn driver_of(node: &Path) -> Option<String> {
    let driver = fs::read_link(node.join("device/driver")).ok()?;
    Some(driver.file_name()?.to_string_lossy().into_owned())
}

/// This computer's render nodes, real graphics cards first.
pub fn render_nodes() -> Vec<RenderNode> {
    let mut nodes: Vec<RenderNode> = fs::read_dir(DRM)
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let name = entry.ok()?.file_name().to_string_lossy().into_owned();
            name.starts_with("renderD").then(|| RenderNode {
                hardware: driver_of(&Path::new(DRM).join(&name))
                    .is_some_and(|driver| !SOFTWARE_DRIVERS.contains(&driver.as_str())),
                path: Path::new("/dev/dri").join(name),
            })
        })
        .collect();
    nodes.sort_by(|a, b| {
        b.hardware
            .cmp(&a.hardware)
            .then_with(|| a.path.cmp(&b.path))
    });
    nodes
}

/// Whether machines can get this computer's graphics card.
pub fn accelerated() -> bool {
    render_nodes().first().is_some_and(|node| node.hardware)
}
