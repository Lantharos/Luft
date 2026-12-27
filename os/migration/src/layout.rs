use std::collections::HashSet;
use std::fs::File;
use std::os::unix::fs::FileExt;

use anyhow::{Context, Result, ensure};
use luft_meet::resize::{ROOT_TYPE, STARTUP_TYPE, STATE_TYPE};
use uuid::Uuid;

use super::{Stage, aligned, offline::Partition};

const HEADER: usize = 92;
const ENTRY: usize = 128;
const TABLE: usize = 128 * ENTRY;

fn lba(bytes: &[u8], at: usize) -> u64 {
    u64::from_le_bytes(bytes[at..at + 8].try_into().unwrap())
}

fn word(bytes: &[u8], at: usize) -> u32 {
    u32::from_le_bytes(bytes[at..at + 4].try_into().unwrap())
}

fn guid(bytes: &[u8], at: usize) -> Uuid {
    Uuid::from_bytes_le(bytes[at..at + 16].try_into().unwrap())
}

fn checksum(header: &mut [u8], table: &[u8]) {
    header[88..92].copy_from_slice(&crc32fast::hash(table).to_le_bytes());
    header[16..20].fill(0);
    let crc = crc32fast::hash(&header[..HEADER]);
    header[16..20].copy_from_slice(&crc.to_le_bytes());
}

fn backup(primary: &[u8]) -> Vec<u8> {
    let (header, table) = primary.split_at(primary.len() - TABLE);
    let mut mirrored = header.to_vec();
    let last = lba(header, 32);
    mirrored[24..32].copy_from_slice(&last.to_le_bytes());
    mirrored[32..40].copy_from_slice(&1u64.to_le_bytes());
    let entries = last - (TABLE / header.len()) as u64;
    mirrored[72..80].copy_from_slice(&entries.to_le_bytes());
    checksum(&mut mirrored, table);
    [table, &mirrored].concat()
}

fn read(disk: &File, at: u64, size: usize) -> Result<Vec<u8>> {
    let mut storage = vec![0; size + 4096];
    let bytes = aligned(&mut storage, size);
    disk.read_exact_at(bytes, at)?;
    Ok(bytes.to_vec())
}

fn write(disk: &File, at: u64, bytes: &[u8]) -> Result<()> {
    let mut storage = vec![0; bytes.len() + 4096];
    let buffer = aligned(&mut storage, bytes.len());
    buffer.copy_from_slice(bytes);
    disk.write_all_at(buffer, at)?;
    disk.sync_data()?;
    disk.read_exact_at(buffer, at)?;
    ensure!(buffer == bytes, "Partition table verification failed");
    Ok(())
}

pub(super) struct Layout {
    original: Vec<u8>,
    primary: Vec<u8>,
    alternate: Vec<u8>,
    sector: u64,
    end: u64,
    pub start: u64,
    pub size: u64,
}

impl Layout {
    pub fn sector_size(&self) -> u64 {
        self.sector
    }

    pub fn snapshot(disk: &File, sector: usize) -> Result<Vec<u8>> {
        ensure!(matches!(sector, 512 | 4096), "Unsupported sector size");
        read(disk, sector as u64, sector + TABLE)
    }

    pub fn identify(table: &[u8], sector: usize, part: &Partition, kind: &str) -> Result<Uuid> {
        let entry = table[sector..]
            .as_chunks::<ENTRY>()
            .0
            .get(part.index)
            .context("Missing partition entry")?;
        let unit = sector as u64;
        let first = lba(entry, 32);
        let last = lba(entry, 40);
        ensure!(
            guid(entry, 0) == Uuid::parse_str(kind)?
                && first == part.start / unit
                && part.start.is_multiple_of(unit)
                && last.checked_sub(first).and_then(|n| n.checked_add(1)) == Some(part.size / unit)
                && part.size.is_multiple_of(unit),
            "Kernel partition does not match the GPT"
        );
        Ok(guid(entry, 16))
    }

    pub fn check_boot(&self, boot: &Partition) -> Result<()> {
        Self::identify(
            &self.original,
            self.sector as usize,
            boot,
            luft_meet::handoff::Role::Start.partition_type(),
        )
        .map(|_| ())
    }

    /// The partition that holds the startup images where the EFI partition is too small for them.
    pub fn startup(table: &[u8], sector: usize) -> Result<Option<Uuid>> {
        let kind = Uuid::parse_str(STARTUP_TYPE)?;
        Ok(table[sector..]
            .as_chunks::<ENTRY>()
            .0
            .iter()
            .find(|entry| guid(&entry[..], 0) == kind)
            .map(|entry| guid(entry, 16)))
    }

    pub fn plan(
        original: Vec<u8>,
        bytes: u64,
        system: Uuid,
        state: Uuid,
        shift: u64,
    ) -> Result<Self> {
        let sector = original.len().checked_sub(TABLE).context("Missing GPT")?;
        ensure!(matches!(sector, 512 | 4096), "Unsupported sector size");
        let unit = sector as u64;
        ensure!(
            bytes.is_multiple_of(unit) && bytes > (2 * original.len() + sector) as u64,
            "Invalid disk size"
        );
        let last = bytes / unit - 1;
        let end = bytes - original.len() as u64;
        let mut primary = original.clone();
        let (header, entries) = primary.split_at_mut(sector);
        ensure!(
            &header[..8] == b"EFI PART"
                && word(header, 8) == 0x10000
                && word(header, 12) == HEADER as u32
                && lba(header, 24) == 1
                && lba(header, 32) == last
                && lba(header, 40) >= 2 + (TABLE / sector) as u64
                && lba(header, 48) < end / unit
                && !guid(header, 56).is_nil()
                && lba(header, 72) == 2
                && word(header, 80) == 128
                && word(header, 84) == ENTRY as u32,
            "Unsupported GPT layout"
        );
        checksum(header, entries);
        ensure!(header == &original[..sector], "Damaged GPT");
        let mut ids = HashSet::from([state, guid(header, 56), Uuid::nil()]);
        ensure!(ids.len() == 3, "Invalid state identifier");
        let mut ranges = Vec::new();
        let mut spare = None;
        let mut target = None;
        for (index, entry) in entries.as_chunks::<ENTRY>().0.iter().enumerate() {
            if guid(entry, 0).is_nil() {
                if spare.is_none() && entry.iter().all(|b| *b == 0) {
                    spare = Some(index);
                }
                continue;
            }
            let id = guid(entry, 16);
            let (first, last) = (lba(entry, 32), lba(entry, 40));
            ensure!(
                ids.insert(id)
                    && first <= last
                    && first >= lba(header, 40)
                    && last <= lba(header, 48),
                "Invalid partition"
            );
            ranges.push((first, last));
            if id == system {
                ensure!(
                    guid(entry, 0) == Uuid::parse_str(ROOT_TYPE)?,
                    "Unexpected system partition"
                );
                target = Some((index, first, last));
            }
        }
        ranges.sort_unstable();
        ensure!(
            ranges.windows(2).all(|r| r[0].1 < r[1].0),
            "Overlapping partitions"
        );
        let (index, first, last) = target.context("Missing system partition")?;
        let size = (last - first + 1) * unit;
        ensure!(
            shift > 0 && shift < size && shift.is_multiple_of(unit),
            "Invalid split"
        );
        let at = first + shift / unit;
        let root = &mut entries[index * ENTRY..][..ENTRY];
        root[40..48].copy_from_slice(&(at - 1).to_le_bytes());
        let free = spare.context("No free partition entry")?;
        let next = &mut entries[free * ENTRY..][..ENTRY];
        next[..16].copy_from_slice(&Uuid::parse_str(STATE_TYPE)?.to_bytes_le());
        next[16..32].copy_from_slice(&state.to_bytes_le());
        next[32..40].copy_from_slice(&at.to_le_bytes());
        next[40..48].copy_from_slice(&last.to_le_bytes());
        for (bytes, ch) in next[56..]
            .as_chunks_mut::<2>()
            .0
            .iter_mut()
            .zip("Luft state".encode_utf16())
        {
            bytes.copy_from_slice(&ch.to_le_bytes());
        }
        checksum(header, entries);
        Ok(Self {
            original,
            alternate: backup(&primary),
            primary,
            sector: unit,
            end,
            start: first * unit,
            size,
        })
    }

    pub fn check_original(&self, disk: &File) -> Result<()> {
        ensure!(
            read(disk, self.sector, self.original.len())? == self.original
                && read(disk, self.end, self.original.len())? == backup(&self.original),
            "Original partition tables disagree"
        );
        Ok(())
    }

    pub fn check_final(&self, disk: &File) -> Result<()> {
        ensure!(
            read(disk, self.sector, self.primary.len())? == self.primary
                && read(disk, self.end, self.alternate.len())? == self.alternate,
            "Partition tables disagree after migration"
        );
        Ok(())
    }

    pub fn check_target(&self, disk: &File, target: &Partition) -> Result<()> {
        self.check_final(disk)?;
        Self::identify(&self.primary, self.sector as usize, target, ROOT_TYPE)?;
        ensure!(target.start == self.start, "Different system partition");
        Ok(())
    }

    pub fn copying(&self, disk: &File) -> Result<bool> {
        let front = read(disk, self.sector, self.original.len())?;
        let back = read(disk, self.end, self.original.len())?;
        ensure!(
            front == self.original || back == self.alternate,
            "Cannot identify the original disk"
        );
        Ok(front == self.original && back == backup(&self.original))
    }

    pub fn commit(&self, disk: &File, mut progress: impl FnMut(Stage) -> Result<()>) -> Result<()> {
        let sector = self.sector as usize;
        let front = read(disk, self.sector, self.primary.len())?;
        if read(disk, self.end, self.alternate.len())? != self.alternate {
            ensure!(front == self.original, "Cannot replace backup GPT");
            write(disk, self.end, &self.alternate[..TABLE])?;
            progress(Stage::BackupEntries)?;
            write(disk, self.end + TABLE as u64, &self.alternate[TABLE..])?;
            progress(Stage::Backup)?;
        }
        if front != self.primary {
            write(disk, 2 * self.sector, &self.primary[sector..])?;
            progress(Stage::PrimaryEntries)?;
            write(disk, self.sector, &self.primary[..sector])?;
        }
        self.check_final(disk)
    }
}
