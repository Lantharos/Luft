use std::collections::BTreeMap;
use std::ffi::{CString, OsStr};
use std::fs::{self, Metadata};
use std::ops::Bound;
use std::os::unix::fs::MetadataExt;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::{Context, Result, bail};
use rustix::fs::{lgetxattr, lgetxattr_query, llistxattr, llistxattr_query};

use super::{Layout, inside};

const PLAIN_FOLDER: u32 = 0o040755;
const PLAIN_FILE: u32 = 0o100644;
const FOLLOWED: usize = 8;

/// Attributes that aren't the packages': the labels come from the policy, and what the overlay
/// notes for itself means nothing outside of it.
const LABEL: &[u8] = b"security.selinux";
const OVERLAY: &[u8] = b"trusted.";

/// Seconds and nanoseconds.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Time(pub i64, pub i64);

impl Time {
    fn now() -> Result<Self> {
        let now = SystemTime::now().duration_since(UNIX_EPOCH)?;
        Ok(Self(now.as_secs().try_into()?, now.subsec_nanos().into()))
    }
}

/// A file in one of the build root's layers, with the digest of its content as its package
/// names it, unless a scriptlet may have changed it since.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Source {
    pub file: PathBuf,
    pub size: u64,
    pub digest: Option<String>,
}

/// What a file holds: a file in one of the build root's layers, or text the build makes.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Content {
    Layer(Source),
    Text(String),
}

impl Content {
    pub fn size(&self) -> u64 {
        match self {
            Self::Layer(source) => source.size,
            Self::Text(text) => text.len() as u64,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Kind {
    Folder,
    File(Content),
    Link(PathBuf),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Entry {
    pub kind: Kind,
    pub mode: u32,
    pub uid: u32,
    pub gid: u32,
    pub modified: Time,
    pub attributes: Vec<(CString, Vec<u8>)>,
}

fn attributes(path: &Path) -> Result<Vec<(CString, Vec<u8>)>> {
    let mut names = vec![0; llistxattr_query(path)?];
    let length = llistxattr(path, &mut names)?;
    names[..length]
        .split(|byte| *byte == 0)
        .filter(|name| !name.is_empty() && *name != LABEL && !name.starts_with(OVERLAY))
        .map(|name| {
            let name = CString::new(name)?;
            let mut value = vec![0; lgetxattr_query(path, &name)?];
            let length = lgetxattr(path, &name, &mut value)?;
            value.truncate(length);
            Ok((name, value))
        })
        .collect()
}

/// The path a link's `target` names when the link is in `folder`.
fn joined(folder: &Path, target: &Path) -> PathBuf {
    let mut path = folder.to_owned();
    for part in target.components() {
        match part {
            Component::ParentDir => drop(path.pop()),
            Component::CurDir => {}
            part => path.push(part),
        }
    }
    path
}

/// What an extension holds, by absolute path, before any of it is written. Everything but the
/// text the build makes itself is as it is in the build root.
pub struct Tree<'a> {
    layout: &'a Layout<'a>,
    made: Time,
    entries: BTreeMap<PathBuf, Entry>,
}

impl<'a> Tree<'a> {
    pub fn of(layout: &'a Layout<'a>) -> Result<Self> {
        Ok(Self {
            layout,
            made: Time::now()?,
            entries: BTreeMap::new(),
        })
    }

    /// The file in the topmost layer that has it. An overlay can't clone what it shows to
    /// another file system, but a layer has whole files at their own paths.
    fn layer(&self, path: &Path) -> Result<PathBuf> {
        self.layout
            .layers
            .iter()
            .map(|layer| inside(layer, path))
            .find(|file| {
                file.symlink_metadata()
                    .is_ok_and(|metadata| metadata.is_file())
            })
            .with_context(|| format!("No package brings {}", path.display()))
    }

    fn read(&self, path: &Path, metadata: &Metadata) -> Result<Entry> {
        let at = inside(self.layout.root, path);
        let kind = if metadata.is_dir() {
            Kind::Folder
        } else if metadata.is_symlink() {
            Kind::Link(fs::read_link(&at)?)
        } else if metadata.is_file() {
            Kind::File(Content::Layer(Source {
                file: self.layer(path)?,
                size: metadata.len(),
                digest: self.layout.packaged(path, metadata),
            }))
        } else {
            bail!("It's neither a file, a folder nor a link");
        };
        Ok(Entry {
            kind,
            mode: metadata.mode(),
            uid: metadata.uid(),
            gid: metadata.gid(),
            modified: Time(metadata.mtime(), metadata.mtime_nsec()),
            attributes: attributes(&at)?,
        })
    }

    fn plain(&self, kind: Kind, mode: u32) -> Entry {
        Entry {
            kind,
            mode,
            uid: 0,
            gid: 0,
            modified: self.made,
            attributes: Vec::new(),
        }
    }

    /// Adds the folder `at` and those above it. The topmost layer decides a merged folder's
    /// owner and mode, so one the root has already stays as it is there, and a new one gets
    /// what the root's `from` has.
    pub fn folder(&mut self, from: &Path, at: &Path) -> Result<()> {
        if self.holds(at) {
            return Ok(());
        }
        if let Some(parent) = at.parent() {
            self.folder(from.parent().unwrap_or(parent), parent)?;
        }
        let there = [at, from].into_iter().find_map(|path| {
            let metadata = inside(self.layout.root, path).symlink_metadata().ok()?;
            metadata.is_dir().then_some((path, metadata))
        });
        let entry = match there {
            Some((path, metadata)) => self
                .read(path, &metadata)
                .with_context(|| format!("Reading {}", path.display()))?,
            None => self.plain(Kind::Folder, PLAIN_FOLDER),
        };
        self.entries.insert(at.to_owned(), entry);
        Ok(())
    }

    /// Adds what the root has at `from` as `at`, with the folders it's in.
    pub fn add(&mut self, from: &Path, at: &Path) -> Result<()> {
        let context = || format!("Reading {}", from.display());
        let metadata = inside(self.layout.root, from)
            .symlink_metadata()
            .with_context(context)?;
        if metadata.is_dir() {
            return self.folder(from, at);
        }
        if let (Some(from), Some(at)) = (from.parent(), at.parent()) {
            self.folder(from, at)?;
        }
        let entry = self.read(from, &metadata).with_context(context)?;
        self.entries.insert(at.to_owned(), entry);
        Ok(())
    }

    /// Adds a file with `text` that no package brings.
    pub fn write(&mut self, at: &Path, text: String) -> Result<()> {
        if let Some(parent) = at.parent() {
            self.folder(parent, parent)?;
        }
        let entry = self.plain(Kind::File(Content::Text(text)), PLAIN_FILE);
        self.entries.insert(at.to_owned(), entry);
        Ok(())
    }

    pub fn holds(&self, path: &Path) -> bool {
        self.entries.contains_key(path)
    }

    /// Every path with what it is, folders before what's in them.
    pub fn entries(&self) -> impl DoubleEndedIterator<Item = (&Path, &Entry)> {
        self.entries
            .iter()
            .map(|(path, entry)| (path.as_path(), entry))
    }

    /// The size of all the files together.
    pub fn size(&self) -> u64 {
        self.entries
            .values()
            .filter_map(|entry| match &entry.kind {
                Kind::File(content) => Some(content.size()),
                _ => None,
            })
            .sum()
    }

    /// Where the tree's links lead, to be changed.
    pub fn links(&mut self) -> impl Iterator<Item = &mut PathBuf> {
        self.entries
            .values_mut()
            .filter_map(|entry| match &mut entry.kind {
                Kind::Link(target) => Some(target),
                _ => None,
            })
    }

    /// What `folder` holds whose names end in `extension`.
    fn named<'b>(&'b self, folder: &'b str, extension: &'b str) -> impl Iterator<Item = &'b Path> {
        let folder = Path::new(folder);
        self.entries
            .range::<Path, _>((Bound::Excluded(folder), Bound::Unbounded))
            .map(|(path, _)| path.as_path())
            .take_while(move |path| path.starts_with(folder))
            .filter(move |path| {
                path.parent() == Some(folder) && path.extension() == Some(OsStr::new(extension))
            })
    }

    pub fn names(&self, folder: &str, extension: &str) -> Vec<String> {
        self.named(folder, extension)
            .filter_map(|path| path.file_name()?.to_str())
            .map(str::to_owned)
            .collect()
    }

    /// The text of the files in `folder` whose names end in `extension`.
    pub fn texts(&self, folder: &str, extension: &str) -> Vec<String> {
        self.named(folder, extension)
            .filter_map(|path| self.text(path))
            .collect()
    }

    fn text(&self, path: &Path) -> Option<String> {
        let mut path = path.to_owned();
        for _ in 0..FOLLOWED {
            path = match &self.entries.get(&path)?.kind {
                Kind::File(Content::Text(text)) => return Some(text.clone()),
                Kind::File(Content::Layer(source)) => {
                    return fs::read_to_string(&source.file).ok();
                }
                Kind::Link(target) => joined(path.parent()?, target),
                Kind::Folder => return None,
            };
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;
    use std::os::unix::fs::{PermissionsExt, symlink};

    use rustix::fs::{XattrFlags, lsetxattr};

    use super::*;

    fn file(folder: &Path, path: &str, text: &str, mode: u32) {
        let at = folder.join(path);
        fs::create_dir_all(at.parent().unwrap()).unwrap();
        fs::write(&at, text).unwrap();
        fs::set_permissions(at, fs::Permissions::from_mode(mode)).unwrap();
    }

    #[test]
    fn takes_each_file_from_the_newest_layer_and_folders_as_the_root_has_them() {
        let scratch = tempfile::tempdir().unwrap();
        let [root, new, old] = ["root", "new", "old"].map(|name| scratch.path().join(name));
        for (folder, path, text) in [
            (&root, "usr/bin/a", "newer"),
            (&new, "usr/bin/a", "newer"),
            (&old, "usr/bin/a", "older"),
            (&root, "etc/odd/b", "d /var/lib/odd"),
            (&old, "etc/odd/b", "d /var/lib/odd"),
        ] {
            file(folder, path, text, 0o4711);
        }
        fs::set_permissions(root.join("etc/odd"), fs::Permissions::from_mode(0o750)).unwrap();
        let odd = root.join("usr/bin/a");
        lsetxattr(&odd, "user.odd", b"value", XattrFlags::empty()).unwrap();
        fs::create_dir_all(root.join("usr/lib/tmpfiles.d")).unwrap();
        symlink("../../../etc/odd/b", root.join("usr/lib/tmpfiles.d/b.conf")).unwrap();
        let layers = [new, old];
        let layout = Layout {
            lower: Path::new("/nothing"),
            root: &root,
            layers: &layers,
            files: HashMap::new(),
        };
        let mut tree = Tree::of(&layout).unwrap();
        for (from, at) in [
            ("/usr/bin/a", "/usr/bin/a"),
            ("/etc/odd/b", "/usr/share/factory/etc/odd/b"),
            ("/etc/odd/b", "/etc/odd/b"),
            ("/usr/lib/tmpfiles.d/b.conf", "/usr/lib/tmpfiles.d/b.conf"),
        ] {
            tree.add(Path::new(from), Path::new(at)).unwrap();
        }
        let found = |path: &str| &tree.entries[Path::new(path)];
        let source = |file: PathBuf, size| {
            Kind::File(Content::Layer(Source {
                file,
                size,
                digest: None,
            }))
        };
        let program = found("/usr/bin/a");
        assert_eq!(program.kind, source(layers[0].join("usr/bin/a"), 5));
        assert_eq!(program.mode, 0o104711);
        assert_eq!(
            program.attributes,
            [(c"user.odd".to_owned(), b"value".to_vec())]
        );
        assert_eq!(
            found("/usr/share/factory/etc/odd/b").kind,
            source(layers[1].join("etc/odd/b"), 14)
        );
        assert_eq!(found("/usr/share/factory/etc/odd").mode, 0o040750);
        assert_eq!(found("/usr/share/factory").mode, PLAIN_FOLDER);
        assert_eq!(tree.names("/usr/lib/tmpfiles.d", "conf"), ["b.conf"]);
        assert_eq!(
            tree.texts("/usr/lib/tmpfiles.d", "conf"),
            ["d /var/lib/odd"]
        );
    }
}
