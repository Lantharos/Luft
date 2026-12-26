use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs::{self, File, Metadata};
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, ensure};
use rustix::fs::{lgetxattr, llistxattr};

use super::compare::Comparer;
use super::deep::Deep;
use super::file::{self, Flags, LARGEST_ATTRIBUTE};
use super::transfer::{self, Receipt};
use super::{BLOCK, ENTRY, Progress, parallel};

const TOGETHER: usize = 32768;

enum Expected {
    Itself,
    /// Another name of a file that was already compared.
    Link(PathBuf),
    /// The digest of a file whose data has already left the source.
    Transferred(Receipt),
    Folder {
        entries: usize,
    },
}

struct Pair {
    from: PathBuf,
    to: PathBuf,
    meta: Metadata,
    expected: Expected,
}

struct Checker {
    comparer: Comparer,
    names: Vec<u8>,
    copied_names: Vec<u8>,
    value: Vec<u8>,
    copied_value: Vec<u8>,
}

impl Default for Checker {
    fn default() -> Self {
        Self {
            comparer: Comparer::default(),
            names: vec![0; LARGEST_ATTRIBUTE],
            copied_names: vec![0; LARGEST_ATTRIBUTE],
            value: vec![0; LARGEST_ATTRIBUTE],
            copied_value: vec![0; LARGEST_ATTRIBUTE],
        }
    }
}

fn names(list: &[u8]) -> impl Iterator<Item = &[u8]> {
    list.split(|byte| *byte == 0)
        .filter(|name| !name.is_empty())
}

impl Checker {
    fn attributes(&mut self, from: &Path, to: &Path) -> Result<()> {
        let length = llistxattr(from, self.names.as_mut_slice())?;
        let copied = llistxattr(to, self.copied_names.as_mut_slice())?;
        let list = &self.names[..length];
        ensure!(
            names(list).count() == names(&self.copied_names[..copied]).count(),
            "Extended attribute set differs"
        );
        for name in names(list) {
            let name = OsStr::from_bytes(name);
            let length = lgetxattr(from, name, self.value.as_mut_slice())?;
            let copied = lgetxattr(to, name, self.copied_value.as_mut_slice())?;
            ensure!(
                self.value[..length] == self.copied_value[..copied],
                "Extended attribute differs"
            );
        }
        Ok(())
    }

    fn compare(&mut self, pair: &Pair, progress: &Progress) -> Result<()> {
        let Pair {
            from,
            to,
            meta: old,
            expected,
        } = pair;
        let new = to.symlink_metadata()?;
        progress.add(ENTRY);
        if let Expected::Link(first) = expected {
            let first = first.symlink_metadata()?;
            ensure!(
                (new.dev(), new.ino()) == (first.dev(), first.ino()),
                "Hard link broken"
            );
            return Ok(());
        }
        if old.is_file() {
            progress.add(new.blocks() * BLOCK);
        }
        ensure!(
            old.mode() == new.mode() && old.uid() == new.uid() && old.gid() == new.gid(),
            "Metadata differs"
        );
        self.attributes(from, to)?;
        if let Expected::Transferred(receipt) = expected {
            ensure!(
                Flags::of(&File::open(from)?)? == Flags::of(&File::open(to)?)?,
                "Metadata differs"
            );
            receipt.check(old, to, &mut self.comparer)?;
            return Ok(());
        }
        ensure!(
            file::is_placeholder(old)
                || (old.mtime() == new.mtime() && old.mtime_nsec() == new.mtime_nsec()),
            "Modification time differs"
        );
        if old.is_dir() || old.is_file() {
            let (source, copy) = (File::open(from)?, File::open(to)?);
            ensure!(Flags::of(&source)? == Flags::of(&copy)?, "Metadata differs");
            if old.is_file() {
                ensure!(new.nlink() <= old.nlink(), "Link count differs");
                self.comparer.same(&source, &copy, false)?;
            }
        } else if old.is_symlink() {
            ensure!(
                fs::read_link(from)? == fs::read_link(to)?,
                "Symlink target differs"
            );
        } else {
            ensure!(old.rdev() == new.rdev(), "Device number differs");
        }
        if let Expected::Folder { entries } = expected {
            ensure!(
                fs::read_dir(to)?.count() == *entries,
                "Unexpected entry in copied directory"
            );
        }
        Ok(())
    }
}

fn compare(pairs: &mut Vec<Pair>, progress: &Progress) -> Result<()> {
    parallel::each(pairs, Checker::default, |checker, pair| {
        checker
            .compare(pair, progress)
            .with_context(|| format!("Checking {}", pair.from.display()))
            .map(|()| None::<()>)
    })?;
    pairs.clear();
    Ok(())
}

pub fn tree(from: &Path, to: &Path, progress: &Progress) -> Result<()> {
    let root = to.parent().context("Missing imported home volume")?;
    let mut completed = transfer::read(from, root)?;
    let deep = Deep::default();
    let mut linked = HashMap::new();
    let mut pairs = Vec::with_capacity(TOGETHER);
    let mut folders = vec![(from.to_owned(), to.to_owned(), from.symlink_metadata()?)];
    while let Some((from, to, meta)) = folders.pop() {
        let (from, to) = (deep.reach(from)?, deep.reach(to)?);
        let children = file::children(&from)?;
        let entries = children.len();
        for from in children {
            let meta = from.symlink_metadata()?;
            let to = to.join(from.file_name().context("Missing name")?);
            if meta.is_dir() {
                folders.push((from, to, meta));
                continue;
            }
            let expected = if let Some(receipt) = completed.remove(&*deep.real(&from)) {
                Expected::Transferred(receipt)
            } else if meta.nlink() == 1 {
                Expected::Itself
            } else if let Some(first) = linked.get(&(meta.dev(), meta.ino())) {
                Expected::Link(PathBuf::clone(first))
            } else {
                linked.insert((meta.dev(), meta.ino()), to.clone());
                Expected::Itself
            };
            pairs.push(Pair {
                from,
                to,
                meta,
                expected,
            });
            if pairs.len() == TOGETHER {
                compare(&mut pairs, progress)?;
            }
        }
        pairs.push(Pair {
            from,
            to,
            meta,
            expected: Expected::Folder { entries },
        });
        if pairs.len() == TOGETHER {
            compare(&mut pairs, progress)?;
        }
    }
    compare(&mut pairs, progress)?;
    ensure!(completed.is_empty(), "Missing transferred file");
    Ok(())
}
