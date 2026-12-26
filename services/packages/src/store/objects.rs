use std::collections::{HashMap, HashSet};
use std::fmt::Write as _;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write as _};
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

use anyhow::{Context, Result, anyhow};
use rustix::fs::{AtFlags, CWD, Timespec, Timestamps, ioctl_ficlone, lgetxattr_query, utimensat};
use sha2::{Digest, Sha256};

use super::{NEW, objects};
use crate::build::stage::{Content, Kind, Tree};
use crate::state::builds::make_private;

/// The longest content an image holds itself.
pub const INLINE: u64 = 64;
const CHUNK: usize = 1 << 18;
const CAPABILITIES: &str = "security.capability";

/// Where the object of `digest` is in the folder of objects.
pub fn name(digest: &str) -> String {
    let (folder, rest) = digest.split_at(2);
    format!("{folder}/{rest}")
}

fn written(digest: impl AsRef<[u8]>) -> String {
    let mut text = String::with_capacity(64);
    for byte in digest.as_ref() {
        let _ = write!(text, "{byte:02x}");
    }
    text
}

fn digest_of(file: &Path) -> Result<String> {
    let mut opened = File::open(file)?;
    let mut hash = Sha256::new();
    let mut chunk = vec![0; CHUNK];
    loop {
        match opened.read(&mut chunk)? {
            0 => return Ok(written(hash.finalize())),
            length => hash.update(&chunk[..length]),
        }
    }
}

/// Does `work` for every item on all processors, and gives the answers in the items' order.
fn side_by_side<T: Sync, R: Send>(
    items: &[T],
    work: impl Fn(&T) -> Result<R> + Sync,
) -> Result<Vec<R>> {
    let next = AtomicUsize::new(0);
    let threads = thread::available_parallelism()?.get();
    let mut answers = thread::scope(|scope| {
        let working: Vec<_> = (0..threads.min(items.len()))
            .map(|_| {
                scope.spawn(|| {
                    let mut answers = Vec::new();
                    while let Some((index, item)) = {
                        let index = next.fetch_add(1, Ordering::Relaxed);
                        items.get(index).map(|item| (index, item))
                    } {
                        answers.push((index, work(item)?));
                    }
                    Ok(answers)
                })
            })
            .collect();
        let mut answers = Vec::with_capacity(items.len());
        for thread in working {
            let part: Result<Vec<_>> = thread
                .join()
                .map_err(|_| anyhow!("Storing the packages' files stopped unexpectedly."))?;
            answers.append(&mut part?);
        }
        anyhow::Ok(answers)
    })?;
    answers.sort_unstable_by_key(|(index, _)| *index);
    Ok(answers.into_iter().map(|(_, answer)| answer).collect())
}

/// A file in a layer of the build root whose content is stored too, but in blocks of its own.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Copy {
    pub file: PathBuf,
    pub object: PathBuf,
}

impl Copy {
    /// The same copy after `from`, a folder it's in, was moved to `to`, if it's in there.
    pub fn moved(self, from: &Path, to: &Path) -> Option<Self> {
        let file = to.join(self.file.strip_prefix(from).ok()?);
        Some(Self { file, ..self })
    }

    /// Has the file use the object's blocks. Its content is the same all along, so stopping at
    /// any point leaves it whole. A file with capabilities would lose them and stays as it is.
    fn share(&self) -> Result<()> {
        if lgetxattr_query(&self.file, CAPABILITIES).is_ok() {
            return Ok(());
        }
        let metadata = self.file.symlink_metadata()?;
        let file = OpenOptions::new().write(true).open(&self.file)?;
        ioctl_ficlone(&file, File::open(&self.object)?)?;
        let time = Timespec {
            tv_sec: metadata.mtime(),
            tv_nsec: metadata.mtime_nsec(),
        };
        let times = Timestamps {
            last_access: time,
            last_modification: time,
        };
        utimensat(CWD, &self.file, &times, AtFlags::SYMLINK_NOFOLLOW)?;
        Ok(())
    }
}

/// The object of `digest`, if it's there with `size`.
pub fn stored(digest: &str, size: u64) -> Option<PathBuf> {
    let objects = Objects {
        at: objects(),
        check: false,
    };
    (size > INLINE && objects.there(digest, size)).then(|| objects.place(digest))
}

/// Has every file in `copies` use the blocks of its object, so what's in both takes the space
/// of one. A file with several names is one of them, and gets its time back only once.
pub fn share(copies: &[Copy]) -> Result<()> {
    let mut files = HashSet::new();
    let mut once = Vec::with_capacity(copies.len());
    for copy in copies {
        if files.insert(copy.file.symlink_metadata()?.ino()) {
            once.push(copy);
        }
    }
    side_by_side(&once, |copy| {
        copy.share()
            .with_context(|| format!("Sharing {}", copy.file.display()))
    })
    .map(drop)
}

/// What storing a tree's files came to: the digest of each entry's content that isn't in the
/// image itself, in the tree's order, and the files whose content was stored already.
pub struct Stored {
    pub digests: Vec<Option<String>>,
    pub copies: Vec<Copy>,
}

struct Objects {
    at: PathBuf,
    check: bool,
}

impl Objects {
    fn place(&self, digest: &str) -> PathBuf {
        self.at.join(name(digest))
    }

    fn there(&self, digest: &str, size: u64) -> bool {
        self.place(digest)
            .symlink_metadata()
            .is_ok_and(|metadata| metadata.len() == size)
    }

    /// The digest its package names is enough for a file whose object is there. Anything else
    /// is read, so content is only ever stored under its own digest.
    fn digest(&self, content: &Content) -> Result<String> {
        match content {
            Content::Text(text) => Ok(written(Sha256::digest(text))),
            Content::Layer(source) => match &source.digest {
                Some(digest) if !self.check && self.there(digest, source.size) => {
                    Ok(digest.clone())
                }
                _ => digest_of(&source.file)
                    .with_context(|| format!("Reading {}", source.file.display())),
            },
        }
    }

    fn whole(&self, digest: &str, size: u64) -> bool {
        self.there(digest, size)
            && (!self.check || digest_of(&self.place(digest)).is_ok_and(|found| found == digest))
    }

    /// Stores `content` unless it's there, and says whether it was. A clone has its data on the
    /// drive before its name.
    fn store(&self, digest: &str, content: &Content) -> Result<bool> {
        if self.whole(digest, content.size()) {
            return Ok(true);
        }
        let partial = self.at.join(NEW).join(digest);
        let mut object = OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .mode(0o644)
            .open(&partial)?;
        match content {
            Content::Layer(source) => ioctl_ficlone(&object, File::open(&source.file)?)
                .with_context(|| format!("Storing {}", source.file.display()))?,
            Content::Text(text) => {
                object.write_all(text.as_bytes())?;
                object.sync_all()?;
            }
        }
        let place = self.place(digest);
        if let Some(folder) = place.parent() {
            fs::create_dir_all(folder)?;
        }
        fs::rename(&partial, &place)?;
        Ok(false)
    }
}

/// Stores the content of every file of `tree` that isn't there yet. With `check`, after the
/// drive was damaged, each object the tree needs is read, and written again when it's broken.
pub fn store(tree: &Tree, check: bool) -> Result<Stored> {
    let objects = Objects {
        at: objects(),
        check,
    };
    make_private(&objects.at.join(NEW))?;
    let mut count = 0;
    let mut contents = Vec::new();
    for (index, (_, entry)) in tree.entries().enumerate() {
        count += 1;
        if let Kind::File(content) = &entry.kind
            && content.size() > INLINE
        {
            contents.push((index, content));
        }
    }
    let found = side_by_side(&contents, |(_, content)| objects.digest(content))?;
    let mut firsts: HashMap<&str, usize> = HashMap::new();
    for (position, digest) in found.iter().enumerate() {
        firsts.entry(digest).or_insert(position);
    }
    let unique: Vec<(&str, usize)> = firsts.into_iter().collect();
    let there = side_by_side(&unique, |(digest, position)| {
        objects.store(digest, contents[*position].1)
    })?;
    let cloned: HashSet<usize> = unique
        .iter()
        .zip(there)
        .filter(|(_, there)| !there)
        .map(|((_, position), _)| *position)
        .collect();
    let mut stored = Stored {
        digests: vec![None; count],
        copies: Vec::new(),
    };
    for (position, ((index, content), digest)) in contents.iter().zip(found).enumerate() {
        if let Content::Layer(source) = content
            && !cloned.contains(&position)
        {
            stored.copies.push(Copy {
                file: source.file.clone(),
                object: objects.place(&digest),
            });
        }
        stored.digests[*index] = Some(digest);
    }
    Ok(stored)
}
