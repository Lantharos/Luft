mod layout;

use std::fs::File;
use std::os::unix::fs::FileExt;

use anyhow::{Result, ensure};
use sha2::{Digest, Sha256};

const BLOCK: u64 = 8 << 20;
const SECTOR: u64 = 4096;
type Hash = [u8; 32];

fn aligned(storage: &mut [u8]) -> &mut [u8] {
    let offset = storage.as_ptr().align_offset(SECTOR as usize);
    &mut storage[offset..offset + BLOCK as usize]
}

pub struct Relocation {
    length: u64,
    shift: u64,
}

impl Relocation {
    pub fn new(partition_bytes: u64, shift: u64) -> Result<Self> {
        ensure!(
            shift >= BLOCK && shift < partition_bytes,
            "Invalid relocation distance"
        );
        ensure!(
            shift.is_multiple_of(SECTOR) && partition_bytes.is_multiple_of(SECTOR),
            "Unaligned partition"
        );
        Ok(Self {
            length: partition_bytes - shift,
            shift,
        })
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
            .chain_update(self.length.to_le_bytes())
            .chain_update(self.shift.to_le_bytes())
            .chain_update(manifest)
            .finalize()
            .into()
    }

    pub fn prepare(&self, partition: &File, manifest: &File) -> Result<Hash> {
        let mut storage = vec![0; (BLOCK + SECTOR) as usize];
        let buffer = aligned(&mut storage);
        let mut hashes = Vec::new();
        for (offset, size) in self.blocks() {
            partition.read_exact_at(&mut buffer[..size], offset)?;
            hashes.extend_from_slice(&Sha256::digest(&buffer[..size]));
        }
        manifest.write_all_at(&hashes, 0)?;
        manifest.sync_all()?;
        Ok(self.fingerprint(&hashes))
    }

    pub fn resume(
        &self,
        partition: &File,
        manifest: &File,
        expected: Hash,
        mut progress: impl FnMut(u64, u64) -> Result<()>,
    ) -> Result<()> {
        let mut hashes = vec![0; usize::try_from(self.length.div_ceil(BLOCK))? * 32];
        manifest.read_exact_at(&mut hashes, 0)?;
        ensure!(
            self.fingerprint(&hashes) == expected,
            "Relocation manifest changed"
        );
        let mut storage = vec![0; (BLOCK + SECTOR) as usize];
        let buffer = aligned(&mut storage);
        let mut durable_from = self.length;
        for ((offset, size), hash) in self.blocks().rev().zip(hashes.rchunks_exact(32)) {
            let target = offset + self.shift;
            let bytes = &mut buffer[..size];
            partition.read_exact_at(bytes, target)?;
            if &Sha256::digest(&*bytes)[..] != hash {
                partition.read_exact_at(bytes, offset)?;
                ensure!(
                    &Sha256::digest(&*bytes)[..] == hash,
                    "No intact copy at {offset}"
                );
                if target < durable_from {
                    partition.sync_data()?;
                    durable_from = offset + size as u64;
                }
                partition.write_all_at(bytes, target)?;
                partition.read_exact_at(bytes, target)?;
                ensure!(
                    &Sha256::digest(&*bytes)[..] == hash,
                    "Copy failed at {target}"
                );
            }
            if offset == 0 {
                partition.sync_data()?;
            }
            progress(self.length - offset, self.length)?;
        }
        Ok(())
    }
}
