use std::collections::{HashMap, HashSet};
use std::mem;
use std::path::PathBuf;

use super::rules::{Rules, is_hidden, shapes_rules};
use super::stat::stat;
use super::tree::{Changes, Folder, Kind, ROOT, Tree};
use super::walk::Visit;
use super::watch::Event;

const DAY: i64 = 24 * 60 * 60 * 1_000_000_000;

#[derive(Default)]
struct Pending {
    lost: bool,
    folders: HashMap<u32, bool>,
    edits: HashMap<u32, HashSet<String>>,
    replacements: HashMap<u32, HashSet<String>>,
    unwatched: Vec<u32>,
}

impl Tree {
    pub(super) fn needs_scan(&self) -> bool {
        !self.polled.is_empty() || self.read_folder(ROOT).is_none()
    }

    pub fn refresh(&mut self, scan: bool) -> Changes {
        self.revision += 1;
        let pending = self.pending();
        if pending.lost {
            self.watcher = super::watch::Watcher::new();
            for folder in &mut self.folders {
                folder.watch = None;
            }
        }
        for folder in pending.unwatched {
            if self.read_folder(folder).is_some() {
                self.folder_mut(folder).watch = None;
                self.polled.insert(folder);
                self.revisit(folder, false, false);
                self.touch(folder, |_| true);
            }
        }
        let everything = pending.lost || self.read_folder(ROOT).is_none();
        if everything {
            self.changes.everything = true;
            self.revisit(ROOT, pending.lost, true);
            if pending.lost {
                for id in 0..self.nodes.len() as u32 {
                    self.touch(id, |_| true);
                }
            }
            return mem::take(&mut self.changes);
        }
        for (id, names) in pending.replacements {
            let Some(folder) = self.folder(id) else {
                continue;
            };
            let replaced: Vec<_> = folder
                .branches
                .iter()
                .filter_map(|&(_, child)| names.contains(self.name(child)).then_some(child))
                .collect();
            for child in replaced {
                self.detach(child, &self.path(child));
                self.changes.names = true;
            }
        }
        for (folder, force) in pending.folders {
            self.revisit(folder, force, false);
        }
        if scan {
            let polled: Vec<u32> = self.polled.iter().copied().collect();
            for folder in polled {
                self.revisit(folder, false, false);
                self.touch(folder, |_| true);
            }
        }
        for (folder, names) in pending.edits {
            self.touch(folder, |name| names.contains(name));
        }
        mem::take(&mut self.changes)
    }

    fn pending(&mut self) -> Pending {
        let mut pending = Pending::default();
        self.watcher.drain(|event| match event {
            Event::Overflow => pending.lost = true,
            Event::Unwatched(folder) => pending.unwatched.push(folder),
            Event::Entry { folder, name, .. } if shapes_rules(&name) => {
                pending.folders.insert(folder, true);
            }
            Event::Entry { name, .. } if is_hidden(&name) => {}
            Event::Entry {
                folder,
                name,
                edit,
                moved_in,
                new_directory,
            } => {
                if !edit {
                    pending.folders.entry(folder).or_insert(false);
                }
                if new_directory {
                    pending.replacements.entry(folder).or_default().insert(name);
                } else if edit || moved_in {
                    pending.edits.entry(folder).or_default().insert(name);
                }
            }
        });
        pending
    }

    fn read_folder(&self, id: u32) -> Option<&Folder> {
        self.folder(id).filter(|folder| folder.read.is_some())
    }

    fn revisit(&mut self, id: u32, force: bool, everything: bool) {
        if !everything && self.read_folder(id).is_none() {
            return;
        }
        let (mut path, mut rules, in_repository) = self.context(id);
        self.changes.names |= self.visit(
            id,
            Visit {
                path: &mut path,
                rules: &mut rules,
                in_repository,
                force,
                everything,
            },
        );
    }

    fn context(&self, id: u32) -> (PathBuf, Rules, bool) {
        let mut ancestors = Vec::new();
        let mut at = id;
        while at != ROOT {
            at = self.nodes[at as usize].parent;
            ancestors.push(at);
        }
        let mut rules = Rules::default();
        let mut in_repository = false;
        for folder in ancestors.into_iter().rev().filter_map(|id| self.folder(id)) {
            rules.push(folder.ignore.as_ref());
            in_repository |= folder.repository;
        }
        (self.path(id), rules, in_repository)
    }

    pub(super) fn touch(&mut self, id: u32, touched: impl Fn(&str) -> bool) {
        let Kind::Folder(slot) = self.nodes[id as usize].kind else {
            return;
        };
        let mut path = self.path(id);
        let folder = &mut self.folders[slot as usize];
        for &child in &folder.children {
            let node = &mut self.nodes[child as usize];
            let name = node.name_in(&folder.names);
            if !matches!(node.kind, Kind::File(_)) || !touched(name) {
                continue;
            }
            path.push(name);
            if let Some(info) = stat(&path)
                && node.modified != info.modified
            {
                if node.modified / DAY != info.modified / DAY {
                    folder.revision = self.revision;
                    self.changes.names = true;
                }
                node.modified = info.modified;
                node.kind = Kind::file(&info);
            }
            path.pop();
            self.changes.files.push(child);
        }
    }
}
