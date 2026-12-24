use std::collections::HashMap;
use std::fs;
use std::mem;
use std::ops::Range;
use std::path::{Path, PathBuf};

use super::rules::{
    CACHE_TAG, REPOSITORY, Rules, ignore_file_modified, is_hidden, is_skipped_folder,
    load_ignore_file,
};
use super::stat::stat;
use super::tree::{Folder, Kind, Tree};

const MAX_NODES: usize = 2_000_000;

pub struct Visit<'a> {
    pub path: &'a mut PathBuf,
    pub rules: &'a mut Rules,
    pub in_repository: bool,
    pub force: bool,
    pub everything: bool,
}

impl Tree {
    pub(super) fn visit(&mut self, id: u32, visit: Visit) -> bool {
        let Some(info) = stat(visit.path).filter(|info| info.is_dir() && info.mount == self.mount)
        else {
            self.detach(id, visit.path);
            return true;
        };
        let Visit {
            path,
            rules,
            in_repository,
            mut force,
            everything,
        } = visit;
        if id != super::tree::ROOT && self.nodes[id as usize].modified != info.modified {
            self.nodes[id as usize].modified = info.modified;
            let parent = self.nodes[id as usize].parent;
            self.folder_mut(parent).revision = self.revision;
            self.changes.names = true;
        }
        self.watch(id, path);
        let folder = self.folder_mut(id);
        if everything && folder.read.is_some() {
            let ignore_modified = folder.ignore.as_ref().map_or(0, |file| file.modified);
            force |=
                ignore_file_modified(path, in_repository || folder.repository) != ignore_modified;
        }
        let mut changed = false;
        if force || folder.read != Some(info.modified) {
            changed = self.read(id, path, rules, in_repository, info.modified);
        }
        let Some(folder) = self.folder(id).filter(|folder| !folder.excluded) else {
            return changed;
        };
        let in_repository = in_repository || folder.repository;
        let ignore = folder.ignore.clone();
        let pushed = rules.push(ignore.as_ref());
        let folders: Vec<u32> = folder
            .branches
            .iter()
            .map(|&(_, child)| child)
            .filter(|&child| {
                self.folder(child)
                    .is_some_and(|folder| everything || force || folder.read.is_none())
            })
            .collect();
        for child in folders {
            path.push(self.name(child));
            changed |= self.visit(
                child,
                Visit {
                    path,
                    rules,
                    in_repository,
                    force,
                    everything,
                },
            );
            path.pop();
        }
        rules.pop(pushed);
        changed
    }

    fn watch(&mut self, id: u32, path: &Path) {
        let folder = self.folder_mut(id);
        if folder.watch.is_some() {
            return;
        }
        let watch = self.watcher.watch(path, id);
        self.folder_mut(id).watch = watch;
        if watch.is_none() {
            self.polled.insert(id);
            return;
        }
        self.polled.remove(&id);
    }

    fn read(
        &mut self,
        id: u32,
        path: &Path,
        rules: &mut Rules,
        in_repository: bool,
        modified: i64,
    ) -> bool {
        let Ok(entries) = fs::read_dir(path) else {
            return false;
        };
        let mut found = Vec::new();
        let mut repository = false;
        let mut excluded = false;
        for entry in entries.flatten() {
            let Ok(name) = entry.file_name().into_string() else {
                continue;
            };
            repository |= name == REPOSITORY;
            excluded |= name == CACHE_TAG;
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            if !is_hidden(&name) && (kind.is_dir() || kind.is_file() || kind.is_symlink()) {
                found.push((name, kind.is_dir()));
            }
        }
        let ignore = load_ignore_file(path, in_repository || repository);
        if excluded {
            found.clear();
        }
        let pushed = rules.push(ignore.as_ref());
        found.retain(|(name, is_dir)| {
            !(*is_dir && is_skipped_folder(name)) && !rules.ignores(&path.join(name), *is_dir)
        });
        rules.pop(pushed);

        let previous = self.folder_mut(id);
        let old_names = mem::take(&mut previous.names);
        let mut known: HashMap<&str, u32> = mem::take(&mut previous.children)
            .into_iter()
            .map(|child| (self.nodes[child as usize].name_in(&old_names), child))
            .collect();
        let mut changed = false;
        let mut children = Vec::with_capacity(found.len());
        let mut names = String::with_capacity(old_names.len());
        for (name, is_dir) in found {
            if let Some(child) = known.remove(name.as_str()) {
                if matches!(self.nodes[child as usize].kind, Kind::Folder(_)) == is_dir {
                    self.nodes[child as usize].name = append_name(&mut names, &name);
                    children.push(child);
                    continue;
                }
                self.discard(child, path.join(&name));
                changed = true;
            }
            if self.live() >= MAX_NODES {
                break;
            }
            let Some(info) = stat(&path.join(&name)) else {
                continue;
            };
            if is_dir && !info.writable {
                continue;
            }
            let child = self.allocate(id, append_name(&mut names, &name), info.modified, is_dir);
            if !is_dir {
                self.changes.files.push(child);
            }
            children.push(child);
            changed = true;
        }
        for (name, child) in known {
            self.discard(child, path.join(name));
            changed = true;
        }
        let branches = children
            .iter()
            .enumerate()
            .filter_map(|(index, &child)| self.folder(child).map(|_| (index as u32, child)))
            .collect();
        let revision = self.revision;
        let folder = self.folder_mut(id);
        changed |= folder.excluded != excluded || names != *old_names;
        *folder = Folder {
            children,
            branches,
            revision: if changed { revision } else { folder.revision },
            names: if !changed { old_names } else { names.into() },
            excluded,
            read: Some(modified),
            repository,
            ignore,
            watch: folder.watch,
        };
        changed
    }
}

fn append_name(names: &mut String, name: &str) -> Range<u32> {
    let start = names.len() as u32;
    names.push_str(name);
    let end = names.len() as u32;
    names.push('\0');
    start..end
}
