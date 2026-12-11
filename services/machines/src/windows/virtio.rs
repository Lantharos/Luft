//! virtio-win, Fedora's signed Windows drivers for virtio devices and the
//! QEMU guest agent, at a version checked here.

use std::path::{Path, PathBuf};

use anyhow::Result;

use super::download::{self, Progress};

const VERSION: &str = "0.1.302";
const SHA256: &str = "303f7ae40dad495d6ae474fdc571df58958a4dbc5c37a522d80f9a203867949d";

fn url() -> String {
    format!(
        "https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-{VERSION}-1/virtio-win-{VERSION}.iso"
    )
}

pub fn disc(cache: &Path) -> PathBuf {
    cache.join(format!("virtio-win-{VERSION}.iso"))
}

pub async fn fetch(cache: &Path, progress: Progress, part: usize) -> Result<PathBuf> {
    let disc = disc(cache);
    download::fetch(url(), &disc, Some(SHA256), progress, part).await?;
    Ok(disc)
}
