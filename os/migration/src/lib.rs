mod layout;

use std::fs::File;
use std::io::{Seek, SeekFrom};
use std::os::unix::fs::FileExt;

use anyhow::{Result, ensure};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use layout::Layout;

const BLOCK: u64 = 8 << 20;
const SECTOR: u64 = 4096;
type Hash = [u8; 32];

fn aligned(storage: &mut [u8], size: usize) -> &mut [u8] {
    let offset = storage.as_ptr().align_offset(SECTOR as usize);
    &mut storage[offset..offset + size]
}

pub enum Stage {
    Moving { done: u64, total: u64 },
    BackupEntries,
    Backup,
    PrimaryEntries,
}

pub struct Relocation {
    layout: Layout,
    length: u64,
    shift: u64,
    prefix: Vec<u8>,
}

impl Relocation {
    pub fn snapshot(
        disk: &mut File,
        sector: usize,
        system: Uuid,
        state: Uuid,
        shift: u64,
    ) -> Result<Self> {
        let table = Layout::snapshot(disk, sector)?;
        let mut record = Vec::new();
        record.extend_from_slice(system.as_bytes());
        record.extend_from_slice(state.as_bytes());
        record.extend_from_slice(&shift.to_le_bytes());
        record.extend_from_slice(&table);
        let plan = Self::load(disk, &record)?;
        plan.layout.check_original(disk)?;
        Ok(plan)
    }

    pub fn load(disk: &mut File, record: &[u8]) -> Result<Self> {
        ensure!(record.len() > 40, "Missing migration record");
        let system = Uuid::from_slice(&record[..16])?;
        let state = Uuid::from_slice(&record[16..32])?;
        let shift = u64::from_le_bytes(record[32..40].try_into()?);
        let bytes = disk.seek(SeekFrom::End(0))?;
        let layout = Layout::plan(record[40..].to_vec(), bytes, system, state, shift)?;
        ensure!(
            shift >= BLOCK
                && shift.is_multiple_of(SECTOR)
                && layout.size.is_multiple_of(SECTOR)
                && layout.start.is_multiple_of(SECTOR),
            "Unaligned relocation"
        );
        Ok(Self {
            length: layout.size - shift,
            layout,
            shift,
            prefix: record.to_vec(),
        })
    }

    pub fn record(&self) -> &[u8] {
        &self.prefix
    }

    fn blocks(&self) -> impl DoubleEndedIterator<Item = (u64, usize)> {
        (0..self.length.div_ceil(BLOCK)).map(|i| {
            let offset = i * BLOCK;
            (offset, (self.length - offset).min(BLOCK) as usize)
        })
    }

    fn fingerprint(&self, manifest: &[u8]) -> Hash {
        Sha256::new()
            .chain_update(b"luft-relocation-v1")
            .chain_update(&self.prefix)
            .chain_update(manifest)
            .finalize()
            .into()
    }

    pub fn prepare(&self, disk: &File) -> Result<(Vec<u8>, Hash)> {
        self.layout.check_original(disk)?;
        let mut storage = vec![0; (BLOCK + SECTOR) as usize];
        let buffer = aligned(&mut storage, BLOCK as usize);
        let mut hashes = Vec::new();
        for (offset, size) in self.blocks() {
            disk.read_exact_at(&mut buffer[..size], self.layout.start + offset)?;
            hashes.extend_from_slice(&Sha256::digest(&buffer[..size]));
        }
        let root = self.fingerprint(&hashes);
        Ok((hashes, root))
    }

    pub fn resume(
        &self,
        disk: &File,
        hashes: &[u8],
        expected: Hash,
        mut progress: impl FnMut(Stage) -> Result<()>,
    ) -> Result<()> {
        ensure!(
            hashes.len() == usize::try_from(self.length.div_ceil(BLOCK))? * 32
                && self.fingerprint(hashes) == expected,
            "Relocation manifest changed"
        );
        let copying = self.layout.copying(disk)?;
        let mut storage = vec![0; (BLOCK + SECTOR) as usize];
        let buffer = aligned(&mut storage, BLOCK as usize);
        let mut durable_from = self.length;
        for ((offset, size), hash) in self.blocks().rev().zip(hashes.rchunks_exact(32)) {
            let source = self.layout.start + offset;
            let target = source + self.shift;
            let bytes = &mut buffer[..size];
            disk.read_exact_at(bytes, target)?;
            if &Sha256::digest(&*bytes)[..] != hash {
                ensure!(copying, "Relocated data changed at {target}");
                disk.read_exact_at(bytes, source)?;
                ensure!(
                    &Sha256::digest(&*bytes)[..] == hash,
                    "No intact copy at {offset}"
                );
                if offset + self.shift < durable_from {
                    disk.sync_data()?;
                    durable_from = offset + size as u64;
                }
                disk.write_all_at(bytes, target)?;
                disk.read_exact_at(bytes, target)?;
                ensure!(
                    &Sha256::digest(&*bytes)[..] == hash,
                    "Copy failed at {target}"
                );
            }
            if offset == 0 {
                disk.sync_data()?;
            }
            progress(Stage::Moving {
                done: self.length - offset,
                total: self.length,
            })?;
        }
        self.layout.commit(disk, progress)
    }
}
