use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs::{self, File, Metadata};
use std::io::Read;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicU64;

use anyhow::{Context, Result, ensure};
use rustix::fs::{FallocateFlags, IFlags, fallocate, syncfs};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::{file, verify, verity};
use crate::paths;

const RESERVE: u64 = 256 << 20;
const MINIMUM: u64 = 4 << 20;

#[derive(Serialize, Deserialize)]
pub(super) struct Receipt {
    path: Vec<u8>,
    inode: u64,
    size: u64,
    modified: (i64, i64),
    digest: [u8; 32],
}

pub(in crate::disk) fn digest(file: &mut File) -> Result<[u8; 32]> {
    let mut hash = Sha256::new();
    let mut buffer = vec![0; 1 << 20];
    loop {
        let n = file.read(&mut buffer)?;
        if n == 0 {
            return Ok(hash.finalize().into());
        }
        hash.update(&buffer[..n]);
    }
}

impl Receipt {
    fn source(&self, root: &Path) -> PathBuf {
        root.join(OsStr::from_bytes(&self.path))
    }

    pub(super) fn check(&self, old: &Metadata, to: &Path) -> Result<()> {
        let new = to.symlink_metadata()?;
        ensure!(
            old.is_file()
                && new.is_file()
                && old.nlink() == 1
                && new.nlink() == 1
                && old.ino() == self.inode
                && old.len() == self.size
                && new.len() == self.size
                && (new.mtime(), new.mtime_nsec()) == self.modified
                && digest(&mut File::open(to)?)? == self.digest,
            "Transferred file changed: {}",
            to.display()
        );
        Ok(())
    }

    fn release(&self, from: &Path) -> Result<()> {
        let mut source = File::options()
            .read(true)
            .write(true)
            .custom_flags(libc::O_NOFOLLOW)
            .open(from)?;
        let old = source.metadata()?;
        ensure!(
            old.ino() == self.inode && old.nlink() == 1 && old.len() == self.size,
            "Source file changed"
        );
        if old.blocks() == 0 {
            return Ok(());
        }
        ensure!(digest(&mut source)? == self.digest, "Source data changed");
        fallocate(
            &source,
            FallocateFlags::PUNCH_HOLE | FallocateFlags::KEEP_SIZE,
            0,
            old.len(),
        )?;
        Ok(())
    }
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
                let _ = fs::remove_file(&path);
                continue;
            }
            let batch: Vec<Receipt> = serde_json::from_slice(&fs::read(path)?)?;
            for receipt in batch {
                ensure!(
                    files.insert(receipt.source(from), receipt).is_none(),
                    "Duplicate home transfer"
                );
            }
        }
    }
    Ok(files)
}

fn releasable(from: &Path, meta: &Metadata, device: u64) -> Result<Option<IFlags>> {
    if meta.nlink() != 1
        || meta.len() < MINIMUM
        || meta.blocks() * 512 < meta.len() / 2
        || meta.dev() != device
        || meta.mode() & 0o6000 != 0
    {
        return Ok(None);
    }
    let flags = file::flags_of(from, meta);
    if flags.intersects(IFlags::IMMUTABLE | IFlags::APPEND) || flags.bits() & verity::FLAG != 0 {
        return Ok(None);
    }
    if !matches!(
        rustix::fs::lgetxattr(from, "security.capability", &mut [0u8; 64][..]),
        Err(rustix::io::Errno::NODATA)
    ) {
        return Ok(None);
    }
    Ok(Some(flags))
}

fn data_size(path: &Path, meta: &Metadata) -> Result<u64> {
    if meta.blocks() * 512 >= meta.len() {
        return Ok(meta.len());
    }
    let source = File::open(path)?;
    let (mut at, mut bytes) = (0, 0);
    while at < meta.len() {
        let Some((start, end)) = file::data_after(&source, at)? else {
            break;
        };
        bytes += end - start;
        at = end;
    }
    Ok(bytes)
}

fn check_capacity(from: &Path, to: &Path, device: u64, free: u64, limit: u64) -> Result<()> {
    let mut retained = 0u64;
    let mut largest = 0u64;
    let mut movable = 0u64;
    super::visit_files(from, |path, meta| {
        if releasable(path, meta, device)?.is_some() {
            largest = largest.max(meta.len());
            movable += meta.len();
        } else {
            retained += data_size(path, meta)?;
        }
        Ok(())
    })?;
    let target = rustix::fs::statvfs(to)?;
    ensure!(
        retained + movable <= target.f_frsize * target.f_bavail,
        "Home volume is too small for the import"
    );
    let needed = retained + largest.max(limit.min(movable));
    ensure!(
        needed <= free.saturating_sub(16 << 20),
        "Not enough working space for the largest file and files that must be kept"
    );
    Ok(())
}

pub(super) struct Transfer<'a> {
    from: &'a Path,
    to: &'a Path,
    dir: PathBuf,
    completed: Completed,
    pending: Vec<Receipt>,
    bytes: u64,
    limit: u64,
    device: u64,
    next: usize,
}

impl<'a> Transfer<'a> {
    pub fn begin(from: &'a Path, to: &'a Path, bytes: u64) -> Result<Option<Self>> {
        let root = to.parent().context("Missing home volume")?;
        let dir = journal(root);
        let stats = rustix::fs::statvfs(from)?;
        let free = stats.f_frsize * stats.f_bavail;
        if !dir.try_exists()? && bytes <= free.saturating_sub(RESERVE) {
            return Ok(None);
        }
        ensure!(
            crate::disk::in_initrd()?,
            "Limited-space imports require offline startup"
        );
        let completed = read(from, root)?;
        let next = completed.len();
        let device = from.metadata()?.dev();
        let limit = (free / 4).clamp(16 << 20, 512 << 20);
        if next == 0 && fs::read_dir(to)?.next().is_none() {
            check_capacity(from, to, device, free, limit)?;
        }
        Ok(Some(Self {
            limit,
            device,
            from,
            to,
            dir,
            completed,
            pending: Vec::new(),
            bytes: 0,
            next,
        }))
    }

    pub fn file(
        &mut self,
        from: &Path,
        to: &Path,
        meta: &Metadata,
        done: &AtomicU64,
    ) -> Result<bool> {
        if let Some(receipt) = self.completed.remove(from) {
            receipt.check(meta, to)?;
            if meta.blocks() > 0 {
                receipt.release(from)?;
            }
            done.fetch_add(meta.len(), std::sync::atomic::Ordering::Relaxed);
            return Ok(true);
        }
        let Some(flags) = releasable(from, meta, self.device)? else {
            return Ok(false);
        };
        if !self.pending.is_empty() && self.bytes + meta.len() > self.limit {
            self.commit()?;
        }
        let hash = file::copy_contents_and_digest(from, to, meta, flags, done)?;
        file::finish(from, to, meta, flags)?;
        self.pending.push(Receipt {
            path: from
                .strip_prefix(self.from)?
                .as_os_str()
                .as_bytes()
                .to_vec(),
            inode: meta.ino(),
            size: meta.len(),
            modified: (meta.mtime(), meta.mtime_nsec()),
            digest: hash,
        });
        self.bytes += meta.len();
        if self.bytes >= self.limit {
            self.commit()?;
        }
        Ok(true)
    }

    fn commit(&mut self) -> Result<()> {
        paths::ensure_private(&self.dir)?;
        let directory = File::open(&self.dir)?;
        syncfs(&directory)?;
        syncfs(File::open(self.from)?)?;
        let mut check = verify::Verification::new(Completed::new());
        for receipt in &self.pending {
            let from = receipt.source(self.from);
            let to = receipt.source(self.to);
            receipt.check(&from.symlink_metadata()?, &to)?;
            check.metadata(
                &from,
                &to,
                &from.symlink_metadata()?,
                &to.symlink_metadata()?,
            )?;
        }
        paths::write_private(
            &self.dir.join(self.next.to_string()),
            &serde_json::to_vec(&self.pending)?,
        )?;
        directory.sync_all()?;
        for receipt in &self.pending {
            receipt.release(&receipt.source(self.from))?;
        }
        syncfs(File::open(self.from)?)?;
        self.next += self.pending.len();
        self.pending.clear();
        self.bytes = 0;
        Ok(())
    }

    pub fn complete(&mut self) -> Result<()> {
        ensure!(self.completed.is_empty(), "Missing transferred file");
        if !self.pending.is_empty() {
            self.commit()?;
        }
        Ok(())
    }
}
