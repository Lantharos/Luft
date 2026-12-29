use luft_partitions::{ROOT_NAME, ROOT_TYPE, STATE_TYPE, XBOOTLDR_TYPE};

use crate::boot::gpt::Entry;
use crate::boot::load_option::guid_bytes;
use crate::plan::layout::Span;
use crate::windows::helper::drive::raw::RawDisk;
use crate::windows::helper::drive::storage::{MSFT_Disk, MSFT_Partition, Storage};

pub struct Luft {
    pub disk: MSFT_Disk,
    pub root: Span,
    pub startup: Option<Span>,
    pub accounts: Option<Span>,
}

impl Luft {
    pub fn start(&self) -> u64 {
        self.startup.unwrap_or(self.root).offset
    }

    fn end(&self) -> u64 {
        self.accounts.unwrap_or(self.root).end()
    }

    pub fn size(&self) -> u64 {
        self.end() - self.root.offset
    }

    pub fn partitions<'a>(
        &self,
        partitions: &'a [MSFT_Partition],
    ) -> impl Iterator<Item = &'a MSFT_Partition> {
        let spans = [Some(self.root), self.startup, self.accounts];
        let disk = self.disk.Number;
        partitions.iter().filter(move |partition| {
            partition.DiskNumber == disk
                && spans
                    .iter()
                    .flatten()
                    .any(|span| span.offset == partition.Offset)
        })
    }
}

fn span(entry: &Entry, sector: u64) -> Span {
    Span {
        offset: entry.first_lba * sector,
        size: (entry.last_lba + 1 - entry.first_lba) * sector,
    }
}

fn on_disk(disk: MSFT_Disk) -> Option<Luft> {
    let mut raw = RawDisk::open(disk.Number, disk.LogicalSectorSize).ok()?;
    let entries = raw.entries().ok()?;
    let (root_type, startup_type) = (guid_bytes(ROOT_TYPE)?, guid_bytes(XBOOTLDR_TYPE)?);
    let accounts_type = guid_bytes(STATE_TYPE)?;
    let entry = entries
        .iter()
        .find(|entry| entry.kind == root_type && entry.name == ROOT_NAME)?;
    let root = span(entry, raw.sector);
    let startup = entries
        .iter()
        .filter(|other| other.kind == startup_type)
        .map(|other| span(other, raw.sector))
        .find(|startup| startup.end() == root.offset);
    let accounts = entries
        .iter()
        .filter(|other| other.kind == accounts_type)
        .map(|other| span(other, raw.sector))
        .find(|accounts| accounts.offset == root.end());
    Some(Luft {
        disk,
        root,
        startup,
        accounts,
    })
}

pub fn find(storage: &Storage) -> Result<Option<Luft>, String> {
    let mut disks: Vec<u32> = storage
        .all_partitions()?
        .iter()
        .filter(|partition| partition.is_type(&format!("{{{ROOT_TYPE}}}")))
        .map(|partition| partition.DiskNumber)
        .collect();
    disks.sort_unstable();
    disks.dedup();
    for number in disks {
        if let Some(found) = on_disk(storage.disk(number)?) {
            return Ok(Some(found));
        }
    }
    Ok(None)
}
