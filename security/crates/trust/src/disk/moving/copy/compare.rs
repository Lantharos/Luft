use std::fs::File;
use std::os::unix::fs::{FileExt, MetadataExt};

use anyhow::{Result, ensure};
use luft_extents::Reader;
use sha2::{Digest, Sha256};

const WINDOW: u64 = 1 << 20;
const BLOCK: usize = 64 << 10;
static ZEROS: [u8; BLOCK] = [0; BLOCK];

/// Compares files and takes their digests, without reading what neither of them holds.
/// Stretches of zeros don't count in a digest, so it doesn't matter whether they are holes.
pub(super) struct Comparer {
    reader: Reader,
    one: Vec<u8>,
    other: Vec<u8>,
}

impl Default for Comparer {
    fn default() -> Self {
        Self {
            reader: Reader::default(),
            one: vec![0; WINDOW as usize],
            other: vec![0; WINDOW as usize],
        }
    }
}

fn add(hash: &mut Sha256, window: &[u8], at: u64) {
    for (index, block) in window.chunks(BLOCK).enumerate() {
        if block != &ZEROS[..block.len()] {
            hash.update((at + (index * BLOCK) as u64).to_le_bytes());
            hash.update(block);
        }
    }
}

impl Comparer {
    fn windows(&mut self, files: &[&File], size: u64) -> Result<Vec<u64>> {
        if size <= WINDOW {
            return Ok((size > 0).then_some(0).into_iter().collect());
        }
        let mut windows = Vec::new();
        for file in files {
            let inode = self.reader.inode(file, file.metadata()?.ino())?;
            for extent in inode.extents {
                let end = (extent.at + extent.length).min(size).div_ceil(WINDOW);
                windows.extend(extent.at / WINDOW..end);
            }
        }
        windows.sort_unstable();
        windows.dedup();
        Ok(windows)
    }

    /// The digest of two files, once every byte turned out the same.
    pub fn same(&mut self, one: &File, other: &File, digest: bool) -> Result<[u8; 32]> {
        let size = one.metadata()?.len();
        ensure!(other.metadata()?.len() == size, "Size differs");
        let mut hash = Sha256::new();
        for window in self.windows(&[one, other], size)? {
            let at = window * WINDOW;
            let length = (size - at).min(WINDOW) as usize;
            one.read_exact_at(&mut self.one[..length], at)?;
            other.read_exact_at(&mut self.other[..length], at)?;
            ensure!(
                self.one[..length] == self.other[..length],
                "File data differs after {at}"
            );
            if digest {
                add(&mut hash, &self.one[..length], at);
            }
        }
        Ok(hash.finalize().into())
    }

    pub fn digest(&mut self, file: &File) -> Result<[u8; 32]> {
        let size = file.metadata()?.len();
        let mut hash = Sha256::new();
        for window in self.windows(&[file], size)? {
            let at = window * WINDOW;
            let length = (size - at).min(WINDOW) as usize;
            file.read_exact_at(&mut self.one[..length], at)?;
            add(&mut hash, &self.one[..length], at);
        }
        Ok(hash.finalize().into())
    }
}
