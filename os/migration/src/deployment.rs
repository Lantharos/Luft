use std::fs::File;
use std::os::unix::fs::{FileExt, OpenOptionsExt};
use std::path::Path;

use anyhow::{Result, ensure};
use sha2::{Digest, Sha256};

use super::{BLOCK, Relocation, SECTOR, Stage, aligned, blocks};

fn buffer() -> Vec<u8> {
    vec![0; (BLOCK + SECTOR) as usize]
}

impl Relocation {
    pub(super) fn publish(
        &self,
        target: &File,
        image: &Path,
        mut progress: impl FnMut(Stage) -> Result<()>,
    ) -> Result<()> {
        ensure!(self.deployment != [0; 32], "No deployment was authorized");
        let image = File::options()
            .read(true)
            .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
            .open(image)?;
        let metadata = image.metadata()?;
        ensure!(
            metadata.is_file() && metadata.len() == self.shift,
            "Wrong deployment size"
        );
        let mut source = buffer();
        let mut existing = buffer();
        let mut digest = Sha256::new();
        let mut missing = Vec::new();
        for (offset, size) in blocks(self.shift) {
            let bytes = aligned(&mut source, size);
            let current = aligned(&mut existing, size);
            image.read_exact_at(bytes, offset)?;
            digest.update(&*bytes);
            target.read_exact_at(current, offset)?;
            if current != bytes {
                ensure!(
                    current
                        .iter()
                        .zip(&*bytes)
                        .all(|(&old, &new)| old == 0 || old == new),
                    "Unrelated data on the public partition at {offset}"
                );
                missing.push((offset, size, Sha256::digest(&*bytes)));
            }
            progress(Stage::Checking {
                done: offset + size as u64,
                total: self.shift,
            })?;
        }
        ensure!(
            digest.finalize()[..] == self.deployment,
            "Deployment does not match the relocation journal"
        );

        for (offset, size, hash) in missing {
            let bytes = aligned(&mut source, size);
            image.read_exact_at(bytes, offset)?;
            ensure!(
                Sha256::digest(&*bytes) == hash,
                "Staged deployment changed at {offset}"
            );
            target.write_all_at(bytes, offset)?;
            progress(Stage::Publishing {
                done: offset + size as u64,
                total: self.shift,
            })?;
        }
        target.sync_all()?;
        let mut digest = Sha256::new();
        for (offset, size) in blocks(self.shift) {
            let bytes = aligned(&mut existing, size);
            target.read_exact_at(bytes, offset)?;
            digest.update(bytes);
            progress(Stage::Verifying {
                done: offset + size as u64,
                total: self.shift,
            })?;
        }
        ensure!(
            digest.finalize()[..] == self.deployment,
            "Public partition verification failed"
        );
        Ok(())
    }
}
