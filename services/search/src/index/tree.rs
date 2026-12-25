use std::collections::HashSet;
use std::mem;
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use super::rules::IgnoreFile;
use super::stat::{Stat, stat};
use super::watch::Watcher;

pub const ROOT: u32 = 0;

pub struct Node {
    pub parent: u32,
    pub name: Range<u32>,
    pub modified: i64,
    pub kind: Kind,
}

impl Node {
    pub fn name_in<'a>(&self, names: &'a str) -> &'a str {
        &names[self.name.start as usize..self.name.end as usize]
    }
}

pub enum Kind {
    Free,
    File(u32),
    Folder(u32),
}

impl Kind {
    pub(super) fn file(info: &Stat) -> Self {
        let size = if info.is_file() { info.size } else { 0 };
        Self::File(size.try_into().unwrap_or(u32::MAX))
    }
}

pub struct FoundFile<'a> {
    pub id: u32,
    pub name: &'a str,
    pub repository: Option<u32>,
    pub modified: i64,
    pub size: u64,
}

#[derive(Default)]
pub struct Folder {
    pub revision: u64,
    pub children: Vec<u32>,
    pub branches: Vec<(u32, u32)>,
    pub names: Arc<str>,
    pub excluded: bool,
    pub(super) read: Option<i64>,
    pub(super) repository: bool,
    pub(super) ignore: Option<IgnoreFile>,
    pub(super) watch: Option<i32>,
}

#[derive(Default)]
pub struct Changes {
    pub everything: bool,
    pub names: bool,
    pub files: Vec<u32>,
    pub gone: Vec<PathBuf>,
}

pub struct Tree {
    pub(super) revision: u64,
    pub root: PathBuf,
    pub nodes: Vec<Node>,
    pub(super) mount: u64,
    pub(super) watcher: Watcher,
    pub(super) polled: HashSet<u32>,
    pub(super) changes: Changes,
    free: Vec<u32>,
    pub(super) folders: Vec<Folder>,
    free_folders: Vec<u32>,
}

impl Tree {
    pub fn new(root: PathBuf) -> Option<Self> {
        let mount = stat(&root).filter(|info| info.is_dir())?.mount;
        let node = Node {
            parent: ROOT,
            name: 0..0,
            modified: 0,
            kind: Kind::Folder(0),
        };
        Some(Self {
            revision: 0,
            root,
            nodes: vec![node],
            mount,
            watcher: Watcher::new(),
            polled: HashSet::new(),
            changes: Changes::default(),
            free: Vec::new(),
            folders: vec![Folder::default()],
            free_folders: Vec::new(),
        })
    }

    pub fn folder(&self, id: u32) -> Option<&Folder> {
        match self.nodes[id as usize].kind {
            Kind::Folder(slot) => Some(&self.folders[slot as usize]),
            _ => None,
        }
    }

    pub(super) fn folder_mut(&mut self, id: u32) -> &mut Folder {
        match self.nodes[id as usize].kind {
            Kind::Folder(slot) => &mut self.folders[slot as usize],
            _ => unreachable!("only folders are visited"),
        }
    }

    pub fn name(&self, id: u32) -> &str {
        let node = &self.nodes[id as usize];
        let parent = self.folder(node.parent).expect("parent is a folder");
        node.name_in(&parent.names)
    }

    pub fn is_file(&self, id: u32) -> bool {
        matches!(self.nodes[id as usize].kind, Kind::File(_))
    }

    pub fn path(&self, id: u32) -> PathBuf {
        let mut names = Vec::new();
        let mut at = id;
        while at != ROOT {
            let node = &self.nodes[at as usize];
            names.push(self.name(at));
            at = node.parent;
        }
        let mut path = self.root.clone();
        path.extend(names.into_iter().rev());
        path
    }

    /// The outermost repository a file is in, except the home folder itself.
    pub fn repository(&self, id: u32) -> Option<u32> {
        let mut at = self.nodes[id as usize].parent;
        let mut outermost = None;
        while at != ROOT {
            if self.folder(at).is_some_and(|folder| folder.repository) {
                outermost = Some(at);
            }
            at = self.nodes[at as usize].parent;
        }
        outermost
    }

    pub fn files(&self, mut each: impl FnMut(FoundFile)) {
        self.files_in(ROOT, None, &mut each);
    }

    fn files_in(&self, id: u32, repository: Option<u32>, each: &mut impl FnMut(FoundFile)) {
        let Some(folder) = self.folder(id) else {
            return;
        };
        let repository = repository.or((id != ROOT && folder.repository).then_some(id));
        for &child in &folder.children {
            let node = &self.nodes[child as usize];
            match node.kind {
                Kind::File(size) => each(FoundFile {
                    id: child,
                    name: node.name_in(&folder.names),
                    repository,
                    modified: node.modified,
                    size: size.into(),
                }),
                Kind::Folder(_) => self.files_in(child, repository, each),
                Kind::Free => {}
            }
        }
    }

    pub(super) fn allocate(
        &mut self,
        parent: u32,
        name: Range<u32>,
        info: &Stat,
        is_dir: bool,
    ) -> u32 {
        let kind = if is_dir {
            Kind::Folder(self.free_folders.pop().unwrap_or_else(|| {
                self.folders.push(Folder::default());
                (self.folders.len() - 1) as u32
            }))
        } else {
            Kind::file(info)
        };
        let node = Node {
            parent,
            name,
            modified: info.modified,
            kind,
        };
        match self.free.pop() {
            Some(id) => {
                self.nodes[id as usize] = node;
                id
            }
            None => {
                self.nodes.push(node);
                (self.nodes.len() - 1) as u32
            }
        }
    }

    pub fn live(&self) -> usize {
        self.nodes.len() - self.free.len()
    }

    pub(super) fn detach(&mut self, id: u32, path: &Path) {
        self.changes.gone.push(path.to_path_buf());
        if id == ROOT {
            for child in mem::take(&mut self.folder_mut(ROOT).children) {
                self.remove(child);
            }
            self.folder_mut(ROOT).read = None;
            self.folder_mut(ROOT).names = Arc::default();
            self.folder_mut(ROOT).branches.clear();
            return;
        }
        let parent = self.nodes[id as usize].parent;
        let revision = self.revision;
        let folder = self.folder_mut(parent);
        folder.revision = revision;
        if let Some(index) = folder.children.iter().position(|child| *child == id) {
            folder.children.remove(index);
            folder.branches.retain_mut(|(entry, child)| {
                if *entry > index as u32 {
                    *entry -= 1;
                }
                *child != id
            });
        }
        self.remove(id);
    }

    pub(super) fn discard(&mut self, id: u32, path: PathBuf) {
        self.changes.gone.push(path);
        self.remove(id);
    }

    fn remove(&mut self, id: u32) {
        let node = &mut self.nodes[id as usize];

        if let Kind::Folder(slot) = mem::replace(&mut node.kind, Kind::Free) {
            let folder = mem::take(&mut self.folders[slot as usize]);
            self.free_folders.push(slot);
            if let Some(watch) = folder.watch {
                self.watcher.unwatch(watch, id);
            }
            self.polled.remove(&id);
            for child in folder.children {
                self.remove(child);
            }
        }
        self.free.push(id);
    }
}
