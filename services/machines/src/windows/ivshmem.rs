//! Red Hat's IVSHMEM driver, signed by Microsoft, which lets the guest agent
//! reach the memory a machine shares with this computer, where seamless
//! windows draw. virtio-win leaves it out, so it comes from the upstream
//! build it shipped in, an archive inside an archive.

use std::io::Read;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

use super::download::{self, Progress};
use crate::hub::Hub;

const ARCHIVE: &str = "virtio-win-08032022.zip";
const SHA256: &str = "3a642436f9e90e55c8dcd77273e08c463eb279b6dcd6e11ccab05da1282f58a5";
const INNER: &str = "virtio-win-upstream.zip";
const FOLDER: &str = "Win10/amd64";
const FILES: &[&str] = &["ivshmem.inf", "ivshmem.cat", "ivshmem.sys"];

fn url() -> String {
    format!(
        "https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/upstream-virtio/{ARCHIVE}"
    )
}

pub async fn fetch(hub: &Hub, progress: Progress, part: usize) -> Result<PathBuf> {
    let archive = hub.paths.cache().join(ARCHIVE);
    download::fetch(hub, url(), &archive, Some(SHA256), progress, part).await?;
    Ok(archive)
}

/// The driver's files, by name, read out of the archive.
pub fn files(archive: &Path) -> Result<Vec<(&'static str, Vec<u8>)>> {
    let mut outer = zip::ZipArchive::new(std::fs::File::open(archive)?)
        .context("The IVSHMEM driver archive couldn't be read")?;
    let mut inner = Vec::new();
    outer
        .by_name(INNER)
        .with_context(|| format!("The IVSHMEM driver archive has no {INNER}"))?
        .read_to_end(&mut inner)?;
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(inner))
        .context("The IVSHMEM driver archive couldn't be read")?;
    FILES
        .iter()
        .map(|name| {
            let mut file = zip
                .by_name(&format!("{FOLDER}/{name}"))
                .with_context(|| format!("The IVSHMEM driver archive has no {name}"))?;
            let mut bytes = Vec::with_capacity(file.size() as usize);
            file.read_to_end(&mut bytes)?;
            Ok((*name, bytes))
        })
        .collect()
}
