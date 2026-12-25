use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs::{self, File, Metadata};
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::fs::{Advice, FallocateFlags, fadvise, fallocate, syncfs};
use serde::{Deserialize, Serialize};

use super::clones::Placed;
use super::compare::Comparer;
use super::deep::Deep;
use super::{BLOCK, parallel};
use crate::paths;

const SECTOR: u64 = 4096;

#[derive(Serialize, Deserialize)]
pub(super) struct Receipt {
    path: Vec<u8>,
    inode: u64,
    size: u64,
    pub allocated: u64,
    modified: (i64, i64),
    digest: [u8; 32],
    pub shared: Vec<Placed>,
}

impl Receipt {
    fn matches(&self, old: &Metadata, to: &Path) -> Result<()> {
        let new = to.symlink_metadata()?;
        ensure!(
            old.is_file()
                && new.is_file()
                && old.nlink() == 1
                && new.nlink() == 1
                && old.ino() == self.inode
                && old.len() == self.size
                && new.len() == self.size
                && (new.mtime(), new.mtime_nsec()) == self.modified,
            "Transferred file changed: {}",
            to.display()
        );
        Ok(())
    }

    pub fn check(&self, old: &Metadata, to: &Path, comparer: &mut Comparer) -> Result<()> {
        self.matches(old, to)?;
        ensure!(
            comparer.digest(&File::open(to)?)? == self.digest,
            "Transferred data changed: {}",
            to.display()
        );
        Ok(())
    }

    /// Takes a file an earlier run copied, and finishes emptying the source if that run couldn't.
    pub fn resume(&self, from: &Path, old: &Metadata, to: &Path) -> Result<()> {
        if old.blocks() == 0 {
            return self.matches(old, to);
        }
        self.check(old, to, &mut Comparer::default())?;
        empty(from, self.size)
    }
}

fn empty(path: &Path, size: u64) -> Result<()> {
    let file = File::options()
        .write(true)
        .custom_flags(libc::O_NOFOLLOW)
        .open(path)?;
    fallocate(
        &file,
        FallocateFlags::PUNCH_HOLE | FallocateFlags::KEEP_SIZE,
        0,
        size.next_multiple_of(SECTOR),
    )?;
    Ok(())
}

fn journal(root: &Path) -> PathBuf {
    root.join(".imported")
}

pub fn finish(root: &Path) -> Result<()> {
    let path = journal(root);
    if path.try_exists()? {
        fs::remove_dir_all(path)?;
    }
    Ok(())
}

pub(super) type Completed = HashMap<PathBuf, Receipt>;

pub(super) fn read(from: &Path, root: &Path) -> Result<Completed> {
    let mut files = HashMap::new();
    let dir = journal(root);
    if dir.try_exists()? {
        for entry in fs::read_dir(&dir)? {
            let path = entry?.path();
            let valid = path
                .file_name()
                .and_then(OsStr::to_str)
                .is_some_and(|name| !name.is_empty() && name.bytes().all(|b| b.is_ascii_digit()));
            if !valid {
                fs::remove_file(&path)?;
                continue;
            }
            let batch: Vec<Receipt> = serde_json::from_slice(&fs::read(path)?)?;
            for receipt in batch {
                let source = from.join(OsStr::from_bytes(&receipt.path));
                ensure!(
                    files.insert(source, receipt).is_none(),
                    "Duplicate home transfer"
                );
            }
        }
    }
    Ok(files)
}

pub(super) struct Copy<'a> {
    pub from: &'a Path,
    pub to: &'a Path,
    pub meta: &'a Metadata,
    pub shared: Vec<Placed>,
}

/// Empties files of the source once their copies are safe, so the volume has room for the rest.
pub(super) struct Transfer {
    dir: PathBuf,
    source: File,
    target: File,
    next: usize,
}

impl Transfer {
    pub fn started(root: &Path) -> Result<bool> {
        Ok(journal(root).try_exists()?)
    }

    pub fn new(from: &Path, root: &Path, next: usize) -> Result<Self> {
        let dir = journal(root);
        paths::ensure_private(&dir)?;
        let target = File::open(root)?;
        syncfs(&target)?;
        Ok(Self {
            dir,
            source: File::open(from)?,
            target,
            next,
        })
    }

    /// The receipts are on the disk before the first file is emptied, and only once everything
    /// they speak of is.
    pub fn release(&mut self, root: &Path, deep: &Deep, copies: &[Copy<'_>]) -> Result<()> {
        if copies.is_empty() {
            return Ok(());
        }
        let digests = parallel::each(copies, Comparer::default, |comparer, copy| {
            let target = File::open(copy.to)?;
            fadvise(&target, 0, None, Advice::DontNeed)?;
            comparer
                .same(&File::open(copy.from)?, &target, true)
                .with_context(|| copy.from.display().to_string())
                .map(Some)
        })?;
        let receipts = digests
            .into_iter()
            .map(|(index, digest)| {
                let copy = &copies[index];
                Ok(Receipt {
                    path: deep
                        .real(copy.from)
                        .strip_prefix(root)?
                        .as_os_str()
                        .as_bytes()
                        .to_vec(),
                    inode: copy.meta.ino(),
                    size: copy.meta.len(),
                    allocated: copy.meta.blocks() * BLOCK,
                    modified: (copy.meta.mtime(), copy.meta.mtime_nsec()),
                    digest,
                    shared: copy.shared.clone(),
                })
            })
            .collect::<Result<Vec<_>>>()?;
        let mut file = tempfile::NamedTempFile::new_in(&self.dir)?;
        serde_json::to_writer(std::io::BufWriter::new(&mut file), &receipts)?;
        syncfs(&self.target)?;
        file.persist(self.dir.join(self.next.to_string()))?;
        syncfs(&self.target)?;
        self.next += receipts.len();
        parallel::each(
            copies,
            || (),
            |(), copy| empty(copy.from, copy.meta.len()).map(|()| None::<()>),
        )?;
        syncfs(&self.source)?;
        Ok(())
    }
}
