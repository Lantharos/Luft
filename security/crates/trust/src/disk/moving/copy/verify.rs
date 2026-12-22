use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs::{self, File, Metadata};
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{FileExt, MetadataExt};
use std::path::Path;

use anyhow::{Context, Result, ensure};
use rustix::fs::{lgetxattr, llistxattr};

use super::file::data_after;
use super::transfer::{self, Completed};

type Identity = (u64, u64);

pub(super) struct Verification {
    completed: Completed,
    links: HashMap<Identity, Identity>,
    names: Vec<u8>,
    target_names: Vec<u8>,
    source: Vec<u8>,
    copied: Vec<u8>,
}

impl Verification {
    pub(super) fn new(completed: Completed) -> Self {
        Self {
            completed,
            links: HashMap::new(),
            names: vec![0; 65536],
            target_names: vec![0; 65536],
            source: vec![0; 1024 * 1024],
            copied: vec![0; 1024 * 1024],
        }
    }

    fn attributes(&mut self, from: &Path, to: &Path) -> Result<()> {
        let count = llistxattr(from, self.names.as_mut_slice())?;
        let target_count = llistxattr(to, self.target_names.as_mut_slice())?;
        let from_list: Vec<&[u8]> = self.names[..count]
            .split(|byte| *byte == 0)
            .filter(|n| !n.is_empty())
            .collect();
        let to_list: Vec<&[u8]> = self.target_names[..target_count]
            .split(|byte| *byte == 0)
            .filter(|n| !n.is_empty())
            .collect();
        ensure!(
            from_list.len() == to_list.len(),
            "Extended attribute set differs"
        );
        for name in from_list {
            let name = OsStr::from_bytes(name);
            let original = lgetxattr(from, name, self.source.as_mut_slice())?;
            let copied = lgetxattr(to, name, self.copied.as_mut_slice())?;
            ensure!(
                self.source[..original] == self.copied[..copied],
                "Extended attribute differs"
            );
        }
        Ok(())
    }

    fn contents(&mut self, from: &Path, to: &Path) -> Result<()> {
        let source = File::open(from)?;
        let copy = File::open(to)?;
        let mut at = 0;
        loop {
            let next = [data_after(&source, at)?, data_after(&copy, at)?]
                .into_iter()
                .flatten()
                .min();
            let Some((start, end)) = next else {
                return Ok(());
            };
            at = start;
            while at < end {
                let count = (end - at).min(self.source.len() as u64) as usize;
                source.read_exact_at(&mut self.source[..count], at)?;
                copy.read_exact_at(&mut self.copied[..count], at)?;
                ensure!(
                    self.source[..count] == self.copied[..count],
                    "File data differs at {at}"
                );
                at += count as u64;
            }
        }
    }

    fn file(&mut self, from: &Path, to: &Path, old: &Metadata, new: &Metadata) -> Result<()> {
        ensure!(
            old.len() == new.len() && old.nlink() == new.nlink(),
            "Size or link count differs"
        );
        if old.nlink() > 1 {
            let target = (new.dev(), new.ino());
            if let Some(first) = self.links.insert((old.dev(), old.ino()), target) {
                ensure!(target == first, "Hard link broken");
                return Ok(());
            }
        }
        self.contents(from, to)
    }

    pub(super) fn metadata(
        &mut self,
        from: &Path,
        to: &Path,
        old: &Metadata,
        new: &Metadata,
    ) -> Result<()> {
        ensure!(
            old.mode() == new.mode()
                && old.uid() == new.uid()
                && old.gid() == new.gid()
                && super::file::flags_of(from, old) == super::file::flags_of(to, new),
            "Metadata differs"
        );
        self.attributes(from, to)
    }

    fn entry(&mut self, from: &Path, to: &Path) -> Result<()> {
        let old = fs::symlink_metadata(from)?;
        let new = fs::symlink_metadata(to)?;
        self.metadata(from, to, &old, &new)?;
        if let Some(receipt) = self.completed.remove(from) {
            return receipt.check(&old, to);
        }
        ensure!(
            old.mtime() == new.mtime() && old.mtime_nsec() == new.mtime_nsec(),
            "Modification time differs"
        );
        if old.is_dir() {
            let mut count = 0;
            for entry in fs::read_dir(from)? {
                let entry = entry?;
                self.entry(&entry.path(), &to.join(entry.file_name()))
                    .with_context(|| format!("Checking {}", entry.path().display()))?;
                count += 1;
            }
            ensure!(
                fs::read_dir(to)?.count() == count,
                "Unexpected entry in copied directory"
            );
        } else if old.is_file() {
            self.file(from, to, &old, &new)?;
        } else if old.is_symlink() {
            ensure!(
                fs::read_link(from)? == fs::read_link(to)?,
                "Symlink target differs"
            );
        } else {
            ensure!(old.rdev() == new.rdev(), "Device number differs");
        }
        Ok(())
    }
}

pub fn tree(from: &Path, to: &Path) -> Result<()> {
    let root = to.parent().context("Missing imported home volume")?;
    let mut check = Verification::new(transfer::read(from, root)?);
    check.entry(from, to)?;
    ensure!(check.completed.is_empty(), "Missing transferred file");
    Ok(())
}
