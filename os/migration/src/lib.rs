mod deployment;
mod entries;
mod layout;
pub mod offline;
mod progress;
pub mod startup;

pub use progress::run;

use std::fs::File;
use std::io::{Seek, SeekFrom};
use std::ops::Range;
use std::os::unix::fs::FileExt;
use std::sync::mpsc;
use std::thread;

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
const WORKERS: usize = 8;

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
        anyhow::bail!("Expected a recovery key");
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

fn block(length: u64, index: u64) -> (u64, usize) {
    let offset = index * BLOCK;
    (offset, (length - offset).min(BLOCK) as usize)
}

fn blocks(length: u64) -> impl Iterator<Item = (u64, usize)> {
    (0..length.div_ceil(BLOCK)).map(move |index| block(length, index))
}

/// Works on blocks at the same time, in no particular order, and reports each finished one.
fn at_once<T: Send>(
    range: Range<u64>,
    work: impl Fn(u64, &mut [u8]) -> Result<T> + Sync,
    mut done: impl FnMut(u64, T) -> Result<()>,
) -> Result<()> {
    let workers = thread::available_parallelism()?.get().min(WORKERS) as u64;
    let (finished, results) = mpsc::sync_channel(WORKERS);
    thread::scope(|scope| {
        for worker in 0..workers {
            let (range, work, finished) = (range.clone(), &work, finished.clone());
            scope.spawn(move || {
                let mut storage = vec![0; (BLOCK + SECTOR) as usize];
                let buffer = aligned(&mut storage, BLOCK as usize);
                for index in (range.start + worker..range.end).step_by(workers as usize) {
                    let result = work(index, buffer);
                    let failed = result.is_err();
                    if finished.send((index, result)).is_err() || failed {
                        return;
                    }
                }
            });
        }
        drop(finished);
        results
            .into_iter()
            .try_for_each(|(index, result)| done(index, result?))
    })
}

pub enum Stage {
    Fingerprinting { done: u64, total: u64 },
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

    fn prepare(
        &self,
        disk: &File,
        recovery: &[u8],
        progress: &mut impl FnMut(Stage) -> Result<()>,
    ) -> Result<Vec<u8>> {
        self.layout.check_original(disk)?;
        let mut hashes = vec![[0; 32]; usize::try_from(self.length.div_ceil(BLOCK))?];
        let mut done = 0;
        at_once(
            0..hashes.len() as u64,
            |index, buffer| {
                let (offset, size) = block(self.length, index);
                let bytes = &mut buffer[..size];
                disk.read_exact_at(bytes, self.layout.start + offset)
                    .with_context(|| format!("Reading original blocks at {offset}"))?;
                Ok(Sha256::digest(&*bytes).into())
            },
            |index, hash| {
                hashes[index as usize] = hash;
                done += block(self.length, index).1 as u64;
                progress(Stage::Fingerprinting {
                    done,
                    total: self.length,
                })
            },
        )?;
        let mut record = Vec::new();
        record.extend_from_slice(&u32::try_from(self.prefix.len())?.to_le_bytes());
        record.extend_from_slice(&self.prefix);
        record.extend_from_slice(hashes.as_flattened());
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
        let hashes = hashes.as_chunks::<32>().0;
        let mut done = 0;
        let mut end = hashes.len() as u64;
        while end > 0 {
            let start = end.saturating_sub(self.shift / BLOCK);
            at_once(
                start..end,
                |index, buffer| {
                    let (offset, size) = block(self.length, index);
                    let hash = &hashes[index as usize];
                    self.copy(disk, offset, &mut buffer[..size], hash, copying, fresh)?;
                    Ok(size as u64)
                },
                |_, size| {
                    done += size;
                    progress(Stage::Moving {
                        done,
                        total: self.length,
                    })
                },
            )?;
            disk.sync_data().context("Flushing relocated blocks")?;
            end = start;
        }
        if copying {
            self.clear_front(disk, &mut progress)?;
        }
        self.layout.commit(disk, progress)
    }

    /// Moves one block unless an earlier attempt already did. Only blocks whose copies are durable
    /// may have been overwritten by then, so everything copied at the same time has to fit into
    /// `shift`.
    fn copy(
        &self,
        disk: &File,
        offset: u64,
        bytes: &mut [u8],
        hash: &[u8; 32],
        copying: bool,
        fresh: bool,
    ) -> Result<()> {
        let source = self.layout.start + offset;
        let target = source + self.shift;
        if !fresh || !copying {
            disk.read_exact_at(bytes, target)
                .with_context(|| format!("Reading relocated blocks at {target}"))?;
            if Sha256::digest(&*bytes)[..] == hash[..] {
                return Ok(());
            }
        }
        ensure!(copying, "Relocated data changed at {target}");
        disk.read_exact_at(bytes, source)
            .with_context(|| format!("Reading original blocks at {source}"))?;
        ensure!(
            Sha256::digest(&*bytes)[..] == hash[..],
            "No intact copy at {offset}"
        );
        disk.write_all_at(bytes, target)
            .with_context(|| format!("Writing relocated blocks at {target}"))?;
        disk.read_exact_at(bytes, target)
            .with_context(|| format!("Verifying relocated blocks at {target}"))?;
        ensure!(
            Sha256::digest(&*bytes)[..] == hash[..],
            "Copy failed at {target}"
        );
        Ok(())
    }

    fn clear_front(
        &self,
        disk: &File,
        progress: &mut impl FnMut(Stage) -> Result<()>,
    ) -> Result<()> {
        let mut storage = vec![0; (BLOCK + SECTOR) as usize];
        let buffer = aligned(&mut storage, BLOCK as usize);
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
