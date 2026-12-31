use anyhow::{Context, Result};
use luft_disks::mounting;
use luft_disks::udisks::snapshot::{self, Drive};
use luft_disks::udisks::volumes::{Segment, Volume};
use luft_disks::udisks::{self, PARTITION, no_options};
use luft_partitions::Span;

use crate::system::host::wait;

const STARTUP_FILESYSTEM: &str = "vfat";
const ALIGNMENT: u64 = 1 << 20;

pub struct Part {
    pub span: Span,
    pub kind: String,
    pub label: String,
    pub uuid: String,
    pub filesystem: String,
    block: String,
    device: String,
}

pub struct Disk {
    pub parts: Vec<Part>,
    free: Vec<Span>,
}

fn canonical(device: &str) -> String {
    std::fs::canonicalize(device)
        .map_or_else(|_| device.to_owned(), |path| path.display().to_string())
}

fn part(volume: &Volume) -> Part {
    let contents = volume
        .encryption
        .as_ref()
        .and_then(|encryption| encryption.cleartext.as_deref())
        .unwrap_or(volume);
    Part {
        span: Span {
            offset: volume.offset,
            size: volume.size,
        },
        kind: volume
            .partition_type
            .clone()
            .unwrap_or_default()
            .to_ascii_lowercase(),
        label: contents.label.clone(),
        uuid: volume.partition_uuid.to_ascii_lowercase(),
        filesystem: contents.fs_type.clone(),
        block: volume.block.clone(),
        device: canonical(&volume.device),
    }
}

fn describe(drive: &Drive) -> Disk {
    let mut parts = Vec::new();
    let mut free = Vec::new();
    for segment in &drive.segments {
        match segment {
            Segment::Volume(volume) => parts.push(part(volume)),
            Segment::Free { offset, size } => free.push(Span {
                offset: *offset,
                size: *size,
            }),
        }
    }
    Disk { parts, free }
}

pub fn holding(device: &str) -> Result<Disk> {
    let objects = wait(udisks::objects()).map_err(anyhow::Error::msg)?;
    snapshot::build(&objects)
        .drives
        .iter()
        .map(describe)
        .find(|disk| disk.part(device).is_some())
        .context("Luft's partition isn't on any drive")
}

impl Disk {
    pub fn part(&self, device: &str) -> Option<&Part> {
        self.parts.iter().find(|part| part.device == device)
    }

    pub fn free_after(&self, offset: u64) -> Option<Span> {
        self.free
            .iter()
            .copied()
            .find(|span| span.offset >= offset && span.offset - offset < ALIGNMENT)
    }
}

impl Part {
    pub fn resize(&self, size: u64) -> Result<()> {
        wait(udisks::run(
            &self.block,
            PARTITION,
            "Resize",
            &(size, no_options()),
        ))
        .map_err(anyhow::Error::msg)
        .with_context(|| format!("{} couldn't be changed", self.device))
    }

    pub fn delete(&self) -> Result<()> {
        if self.filesystem == STARTUP_FILESYSTEM {
            wait(mounting::release(&self.block)).map_err(anyhow::Error::msg)?;
        }
        wait(udisks::run(
            &self.block,
            PARTITION,
            "Delete",
            &(no_options(),),
        ))
        .map_err(anyhow::Error::msg)
        .with_context(|| format!("{} couldn't be removed", self.device))
    }
}
