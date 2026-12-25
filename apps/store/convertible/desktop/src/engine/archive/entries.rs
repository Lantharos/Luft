use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File, Metadata};
use std::io::{self, BufReader, BufWriter, Read, Write};
use std::os::unix::fs::{PermissionsExt, symlink};
use std::path::{Component, Path, PathBuf};
use std::time::SystemTime;

use gio::prelude::*;

use crate::engine::error::{Failure, Result};
use crate::engine::publish::numbered;
use crate::l10n::L10N;
use luft_i18n::t;

pub enum Kind {
    Folder,
    File,
    Link(PathBuf),
}

pub struct Entry {
    pub path: PathBuf,
    pub kind: Kind,
    pub mode: u32,
    pub modified: Option<SystemTime>,
    pub size: u64,
}

pub fn safe_path(name: &str) -> Option<PathBuf> {
    let mut path = PathBuf::new();
    for component in Path::new(name).components() {
        match component {
            Component::Normal(part) => path.push(part),
            Component::CurDir => {}
            _ => return None,
        }
    }
    (!path.as_os_str().is_empty()).then_some(path)
}

pub type Visit<'a> = dyn FnMut(&Entry, &mut dyn Read) -> Result<()> + 'a;

pub trait Sink {
    fn add(&mut self, entry: &Entry, content: &mut dyn Read) -> Result<()>;
    fn finish(self: Box<Self>) -> Result<()>;
}

const ROOM_KEPT_FREE: u64 = 256 * 1024 * 1024;

pub struct FolderSink {
    root: PathBuf,
    room: u64,
    links: BTreeMap<PathBuf, PathBuf>,
}

fn through_a_link(path: &Path, links: &BTreeMap<PathBuf, PathBuf>) -> bool {
    path.ancestors()
        .skip(1)
        .any(|folder| links.contains_key(folder))
}

impl FolderSink {
    pub fn new(root: PathBuf) -> Result<Self> {
        fs::create_dir_all(&root)?;
        let free = gio::File::for_path(&root)
            .query_filesystem_info(gio::FILE_ATTRIBUTE_FILESYSTEM_FREE, gio::Cancellable::NONE)
            .map_err(|error| Failure::new(t!(L10N, "failure-file", detail = error.to_string())))?
            .attribute_uint64(gio::FILE_ATTRIBUTE_FILESYSTEM_FREE);
        Ok(Self {
            root,
            room: free.saturating_sub(ROOM_KEPT_FREE),
            links: BTreeMap::new(),
        })
    }
}

impl Sink for FolderSink {
    fn add(&mut self, entry: &Entry, content: &mut dyn Read) -> Result<()> {
        let target = self.root.join(&entry.path);
        match &entry.kind {
            Kind::Folder => {
                fs::create_dir_all(target)?;
                return Ok(());
            }
            Kind::Link(leads_to) => {
                self.links.insert(entry.path.clone(), leads_to.clone());
                return Ok(());
            }
            Kind::File => {}
        }
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut file = BufWriter::new(File::create(&target)?);
        let written = io::copy(&mut content.take(self.room + 1), &mut file)?;
        if written > self.room {
            return Err(Failure::new(t!(L10N, "failure-no-room")));
        }
        self.room -= written;
        file.flush()?;
        let file = file
            .into_inner()
            .map_err(|error| Failure::from(error.into_error()))?;
        if let Some(modified) = entry.modified {
            let _ = file.set_modified(modified);
        }
        if entry.mode & 0o777 != 0 {
            fs::set_permissions(&target, fs::Permissions::from_mode(entry.mode & 0o777))?;
        }
        Ok(())
    }

    fn finish(self: Box<Self>) -> Result<()> {
        for (path, leads_to) in &self.links {
            if through_a_link(path, &self.links) {
                return Err(Failure::damaged(path.display()));
            }
            let link = self.root.join(path);
            if let Some(parent) = link.parent() {
                fs::create_dir_all(parent)?;
            }
            if link.is_file() {
                fs::remove_file(&link)?;
            }
            symlink(leads_to, link)?;
        }
        Ok(())
    }
}

fn entry_for(source: &Path, relative: PathBuf, metadata: &Metadata) -> Result<Entry> {
    let kind = if metadata.is_dir() {
        Kind::Folder
    } else if metadata.is_symlink() {
        Kind::Link(fs::read_link(source)?)
    } else if metadata.is_file() {
        Kind::File
    } else {
        return Err(Failure::new(t!(
            L10N,
            "failure-special-file",
            name = relative.display().to_string()
        )));
    };
    Ok(Entry {
        path: relative,
        size: match kind {
            Kind::File => metadata.len(),
            _ => 0,
        },
        kind,
        mode: metadata.permissions().mode(),
        modified: metadata.modified().ok(),
    })
}

pub fn input_size(inputs: &[PathBuf]) -> u64 {
    inputs
        .iter()
        .flat_map(|input| walkdir::WalkDir::new(input).follow_links(false))
        .flatten()
        .filter(|entry| entry.file_type().is_file())
        .filter_map(|entry| entry.metadata().ok())
        .map(|metadata| metadata.len())
        .sum()
}

pub fn visit_paths(inputs: &[PathBuf], visit: &mut Visit<'_>) -> Result<()> {
    let mut taken = BTreeSet::new();
    for input in inputs {
        let name = PathBuf::from(input.file_name().unwrap_or_default());
        let folder = input.is_dir();
        let top = std::iter::once(name.clone())
            .chain((1..).map(|number| numbered(&name, number, folder)))
            .find(|name| taken.insert(name.clone()))
            .expect("a free name");
        for item in walkdir::WalkDir::new(input).follow_links(false) {
            let item = item.map_err(|error| {
                Failure::new(t!(L10N, "failure-file", detail = error.to_string()))
            })?;
            let relative = match item.depth() {
                0 => top.clone(),
                _ => top.join(item.path().strip_prefix(input).unwrap_or(item.path())),
            };
            let metadata = if item.depth() == 0 {
                fs::metadata(item.path())?
            } else {
                fs::symlink_metadata(item.path())?
            };
            let entry = entry_for(item.path(), relative, &metadata)?;
            if let Kind::File = entry.kind {
                visit(&entry, &mut BufReader::new(File::open(item.path())?))?;
            } else {
                visit(&entry, &mut io::empty())?;
            }
        }
    }
    Ok(())
}
