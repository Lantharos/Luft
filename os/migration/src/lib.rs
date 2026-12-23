mod deployment;
mod layout;
pub mod offline;
mod progress;
pub mod startup;

pub use progress::run;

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

fn request_mac(recovery: &[u8], request: &[u8]) -> Result<Hmac<Sha256>> {
    mac(
        recovery,
        b"com.lantharos.Luft/relocation-request/v1",
        request,
    )
}

fn authenticate(recovery: &[u8], record: &[u8]) -> Result<Hmac<Sha256>> {
    mac(recovery, b"com.lantharos.Luft/relocation/v2", record)
}

fn mac(recovery: &[u8], domain: &[u8], record: &[u8]) -> Result<Hmac<Sha256>> {
    let Reading::Key(key) = luft_recovery_key::read(recovery) else {
        anyhow::bail!("Expected the previous disk’s recovery key");
    };
    let key = Zeroizing::new(key);
    let mut mac = Hmac::<Sha256>::new_from_slice(&key).expect("HMAC accepts recovery keys");
    mac.update(domain);
    mac.update(record);
    Ok(mac)
}

fn aligned(storage: &mut [u8], size: usize) -> &mut [u8] {
    let offset = storage.as_ptr().align_offset(SECTOR as usize);
    &mut storage[offset..offset + size]
}

fn blocks(length: u64) -> impl DoubleEndedIterator<Item = (u64, usize)> {
    (0..length.div_ceil(BLOCK)).map(move |i| {
        let offset = i * BLOCK;
        (offset, (length - offset).min(BLOCK) as usize)
    })
}

pub enum Stage {
    Prepared { moving: u64, clearing: u64 },
    Checking { done: u64, total: u64 },
    Verifying { done: u64, total: u64 },
    Publishing { done: u64, total: u64 },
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
    deployment: [u8; 32],
    prefix: Vec<u8>,
}

impl Relocation {
    fn snapshot(
        disk: &mut File,
        sector: usize,
        source: &Partition,
        state: Uuid,
        shift: u64,
        deployment: [u8; 32],
    ) -> Result<Self> {
        let table = Layout::snapshot(disk, sector)?;
        let system = Layout::identify(&table, sector, source, luft_meet::resize::ROOT_TYPE)?;
        let mut record = Vec::new();
        record.extend_from_slice(system.as_bytes());
        record.extend_from_slice(state.as_bytes());
        record.extend_from_slice(&shift.to_le_bytes());
        record.extend_from_slice(&deployment);
        record.extend_from_slice(&table);
        let plan = Self::load(disk, &record)?;
        plan.layout.check_original(disk)?;
        Ok(plan)
    }

    fn load(disk: &mut File, record: &[u8]) -> Result<Self> {
        ensure!(record.len() > 72, "Missing migration record");
        let system = Uuid::from_slice(&record[..16])?;
        let state = Uuid::from_slice(&record[16..32])?;
        let shift = u64::from_le_bytes(record[32..40].try_into()?);
        let bytes = disk.seek(SeekFrom::End(0))?;
        let layout = Layout::plan(record[72..].to_vec(), bytes, system, state, shift)?;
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
            deployment: record[40..72].try_into()?,
            prefix: record.to_vec(),
        })
    }

    fn prepare(&self, disk: &File, recovery: &[u8]) -> Result<Vec<u8>> {
        self.layout.check_original(disk)?;
        let mut storage = vec![0; (BLOCK + SECTOR) as usize];
        let buffer = aligned(&mut storage, BLOCK as usize);
        let mut record = Vec::new();
        record.extend_from_slice(&u32::try_from(self.prefix.len())?.to_le_bytes());
        record.extend_from_slice(&self.prefix);
        for (offset, size) in blocks(self.length) {
            disk.read_exact_at(&mut buffer[..size], self.layout.start + offset)?;
            record.extend_from_slice(&Sha256::digest(&buffer[..size]));
        }
        let tag = authenticate(recovery, &record)?.finalize().into_bytes();
        record.extend_from_slice(&tag);
        Ok(record)
    }

    fn verified<'a>(
        disk: &mut File,
        boot: &Partition,
        record: &'a [u8],
        recovery: &[u8],
    ) -> Result<(Self, &'a [u8])> {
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
        Ok((plan, hashes))
    }

    fn relocate(
        &self,
        disk: &File,
        hashes: &[u8],
        fresh: bool,
        mut progress: impl FnMut(Stage) -> Result<()>,
    ) -> Result<()> {
        let copying = self.layout.copying(disk)?;
        progress(Stage::Prepared {
            moving: self.length,
            clearing: if copying { self.shift } else { 0 },
        })?;
        let mut storage = vec![0; (BLOCK + SECTOR) as usize];
        let buffer = aligned(&mut storage, BLOCK as usize);
        let mut durable_from = self.length;
        for ((offset, size), hash) in blocks(self.length).rev().zip(hashes.rchunks_exact(32)) {
            let source = self.layout.start + offset;
            let target = source + self.shift;
            let bytes = &mut buffer[..size];
            let already_copied = if fresh && copying {
                false
            } else {
                disk.read_exact_at(bytes, target)
                    .with_context(|| format!("Reading relocated blocks at {target}"))?;
                &Sha256::digest(&*bytes)[..] == hash
            };
            if !already_copied {
                ensure!(copying, "Relocated data changed at {target}");
                disk.read_exact_at(bytes, source)
                    .with_context(|| format!("Reading original blocks at {source}"))?;
                ensure!(
                    &Sha256::digest(&*bytes)[..] == hash,
                    "No intact copy at {offset}"
                );
                if offset + self.shift < durable_from {
                    disk.sync_data()
                        .context("Flushing overlapping relocation")?;
                    durable_from = offset + size as u64;
                }
                disk.write_all_at(bytes, target)
                    .with_context(|| format!("Writing relocated blocks at {target}"))?;
                disk.read_exact_at(bytes, target)
                    .with_context(|| format!("Verifying relocated blocks at {target}"))?;
                ensure!(
                    &Sha256::digest(&*bytes)[..] == hash,
                    "Copy failed at {target}"
                );
            }
            if offset == 0 {
                disk.sync_data().context("Flushing relocated partition")?;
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
            disk.write_all_at(bytes, at)
                .with_context(|| format!("Clearing former system blocks at {at}"))?;
            disk.read_exact_at(bytes, at)
                .with_context(|| format!("Checking cleared blocks at {at}"))?;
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
        disk.sync_data().context("Flushing cleared system blocks")?;
        Ok(())
    }
}
