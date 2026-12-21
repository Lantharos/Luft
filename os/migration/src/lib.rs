mod layout;
pub mod offline;

use std::fs::File;
use std::io::{Seek, SeekFrom};
use std::os::unix::fs::FileExt;

use anyhow::{Context, Result, ensure};
use hmac::{Hmac, KeyInit, Mac};
use luft_recovery_key::Reading;
use sha2::{Digest, Sha256};
use uuid::Uuid;
use zeroize::Zeroizing;

use layout::Layout;
use offline::Partition;

const BLOCK: u64 = 8 << 20;
const SECTOR: u64 = 4096;
const TAG_SIZE: usize = 32;

fn authenticate(recovery: &[u8], record: &[u8]) -> Result<Hmac<Sha256>> {
    let Reading::Key(key) = luft_recovery_key::read(recovery) else {
        anyhow::bail!("Expected the machine recovery key");
    };
    let key = Zeroizing::new(key);
    let mut mac = Hmac::<Sha256>::new_from_slice(&key).expect("HMAC accepts recovery keys");
    mac.update(b"com.lantharos.Luft/relocation/v1");
    mac.update(record);
    Ok(mac)
}

fn aligned(storage: &mut [u8], size: usize) -> &mut [u8] {
    let offset = storage.as_ptr().align_offset(SECTOR as usize);
    &mut storage[offset..offset + size]
}

pub enum Stage {
    Prepared,
    Moving { done: u64, total: u64 },
    Clearing { done: u64, total: u64 },
    BackupEntries,
    Backup,
    PrimaryEntries,
}

struct Relocation {
    layout: Layout,
    length: u64,
    shift: u64,
    prefix: Vec<u8>,
}

impl Relocation {
    fn snapshot(
        disk: &mut File,
        sector: usize,
        source: &Partition,
        state: Uuid,
        shift: u64,
    ) -> Result<Self> {
        let table = Layout::snapshot(disk, sector)?;
        let system = Layout::identify(&table, sector, source, luft_meet::resize::ROOT_TYPE)?;
        let mut record = Vec::new();
        record.extend_from_slice(system.as_bytes());
        record.extend_from_slice(state.as_bytes());
        record.extend_from_slice(&shift.to_le_bytes());
        record.extend_from_slice(&table);
        let plan = Self::load(disk, &record)?;
        plan.layout.check_original(disk)?;
        Ok(plan)
    }

    fn load(disk: &mut File, record: &[u8]) -> Result<Self> {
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

    fn blocks(&self) -> impl DoubleEndedIterator<Item = (u64, usize)> {
        (0..self.length.div_ceil(BLOCK)).map(|i| {
            let offset = i * BLOCK;
            (offset, (self.length - offset).min(BLOCK) as usize)
        })
    }

    fn prepare(&self, disk: &File, recovery: &[u8]) -> Result<Vec<u8>> {
        self.layout.check_original(disk)?;
        let mut storage = vec![0; (BLOCK + SECTOR) as usize];
        let buffer = aligned(&mut storage, BLOCK as usize);
        let mut record = Vec::new();
        record.extend_from_slice(&u32::try_from(self.prefix.len())?.to_le_bytes());
        record.extend_from_slice(&self.prefix);
        for (offset, size) in self.blocks() {
            disk.read_exact_at(&mut buffer[..size], self.layout.start + offset)?;
            record.extend_from_slice(&Sha256::digest(&buffer[..size]));
        }
        let tag = authenticate(recovery, &record)?.finalize().into_bytes();
        record.extend_from_slice(&tag);
        Ok(record)
    }

    fn resume(
        disk: &mut File,
        boot: &Partition,
        record: &[u8],
        recovery: &[u8],
        progress: impl FnMut(Stage) -> Result<()>,
    ) -> Result<()> {
        ensure!(record.len() >= TAG_SIZE + 4, "Missing relocation manifest");
        let (payload, tag) = record.split_at(record.len() - TAG_SIZE);
        authenticate(recovery, payload)?
            .verify_slice(tag)
            .map_err(|_| anyhow::anyhow!("Recovery key or relocation manifest does not match"))?;
        let length = u32::from_le_bytes(payload[..4].try_into()?) as usize;
        let (prefix, hashes) = payload[4..]
            .split_at_checked(length)
            .context("Incomplete migration record")?;
        let plan = Self::load(disk, prefix)?;
        ensure!(
            hashes.len() == usize::try_from(plan.length.div_ceil(BLOCK))? * 32,
            "Incomplete relocation manifest"
        );
        plan.layout.check_boot(boot)?;
        plan.relocate(disk, hashes, progress)
    }

    fn relocate(
        &self,
        disk: &File,
        hashes: &[u8],
        mut progress: impl FnMut(Stage) -> Result<()>,
    ) -> Result<()> {
        let copying = self.layout.copying(disk)?;
        progress(Stage::Prepared)?;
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
        if copying {
            self.clear_front(disk, buffer, &mut progress)?;
        }
        self.layout.commit(disk, progress)
    }

    fn clear_front(
        &self,
        disk: &File,
        buffer: &mut [u8],
        progress: &mut impl FnMut(Stage) -> Result<()>,
    ) -> Result<()> {
        buffer.fill(0);
        let mut done = 0;
        while done < self.shift {
            let size = BLOCK.min(self.shift - done);
            let at = self.layout.start + done;
            let bytes = &mut buffer[..size as usize];
            disk.write_all_at(bytes, at)?;
            disk.read_exact_at(bytes, at)?;
            ensure!(
                bytes.iter().all(|&byte| byte == 0),
                "Could not clear old data at {at}"
            );
            done += size;
            progress(Stage::Clearing {
                done,
                total: self.shift,
            })?;
        }
        disk.sync_data()?;
        Ok(())
    }
}
