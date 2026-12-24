mod score;

use std::collections::BinaryHeap;
use std::path::PathBuf;
use std::sync::Arc;

use memchr::memmem::Finder;

use crate::index::tree::{Kind, ROOT, Tree};
use score::{Candidate, Scored, score};

const NO_PARENT: u32 = u32::MAX;

struct Entry {
    lower: u32,
    name: u32,
    directory: u32,
    depth: u16,
    folder: bool,
    modified: i64,
}

struct Directory {
    parent: u32,
    names: Arc<str>,
}

pub struct Hit {
    pub path: String,
    pub folder: bool,
    pub score: f32,
}

#[derive(Default)]
pub struct Names {
    root: PathBuf,
    lower: Vec<u8>,
    directories: Vec<Directory>,
    entries: Vec<Entry>,
}

impl Names {
    pub fn build(tree: &Tree) -> Self {
        let count = tree.live() - 1;
        let mut names = Self {
            root: tree.root.clone(),
            lower: Vec::with_capacity(tree.name_bytes() + count),
            directories: Vec::new(),
            entries: Vec::with_capacity(count),
        };
        let mut stack = vec![(ROOT, NO_PARENT, 0u16)];
        while let Some((id, parent, depth)) = stack.pop() {
            let Some(folder) = tree.folder(id) else {
                continue;
            };
            if folder.excluded || folder.children.is_empty() {
                continue;
            }
            let directory = names.directories.len() as u32;
            names.directories.push(Directory {
                parent,
                names: folder.names.clone(),
            });
            for &child in &folder.children {
                let node = &tree.nodes[child as usize];
                let index = names.entries.len() as u32;
                let is_folder = matches!(node.kind, Kind::Folder(_));
                names.entries.push(Entry {
                    lower: names.lower.len() as u32,
                    name: node.name.start,
                    directory,
                    depth,
                    folder: is_folder,
                    modified: node.modified,
                });
                let name = node.name_in(&folder.names);
                if name.is_ascii() {
                    names.lower.extend_from_slice(name.as_bytes());
                } else {
                    names.lower.extend(name.to_lowercase().bytes());
                }
                names.lower.push(0);
                if is_folder {
                    stack.push((child, index, depth + 1));
                }
            }
        }
        names.lower.make_ascii_lowercase();
        names
    }

    fn directory(&self, index: usize) -> &Directory {
        &self.directories[self.entries[index].directory as usize]
    }

    fn name(&self, index: usize) -> &str {
        let offset = self.entries[index].name as usize;
        self.directory(index).names[offset..]
            .split_once('\0')
            .expect("folder names are NUL terminated")
            .0
    }

    fn lower(&self, index: usize) -> &[u8] {
        let end = self
            .entries
            .get(index + 1)
            .map_or(self.lower.len(), |next| next.lower as usize)
            - 1;
        &self.lower[self.entries[index].lower as usize..end]
    }

    fn ancestors(&self, index: usize) -> impl Iterator<Item = usize> + '_ {
        let mut parent = self.directory(index).parent;
        std::iter::from_fn(move || {
            (parent != NO_PARENT).then(|| {
                let current = parent as usize;
                parent = self.directory(current).parent;
                current
            })
        })
    }

    fn path(&self, index: usize) -> PathBuf {
        let mut parts: Vec<&str> = self
            .ancestors(index)
            .map(|ancestor| self.name(ancestor))
            .collect();
        parts.reverse();
        let mut path = self.root.clone();
        path.extend(parts);
        path.push(self.name(index));
        path
    }

    fn match_index(&self, next: usize, position: usize) -> Option<usize> {
        let before = |entry: &Entry| entry.lower as usize <= position;
        let remaining = &self.entries[next..];
        if !remaining.first().is_some_and(before) {
            return None;
        }
        let mut span = 1;
        while remaining.get(span).is_some_and(before) {
            span *= 2;
        }
        let through = remaining[..span.min(remaining.len())].partition_point(before);
        Some(next + through - 1)
    }

    pub fn find(&self, query: &str, limit: usize, now: i64) -> Vec<Hit> {
        if limit == 0 {
            return Vec::new();
        }
        let folded = query.trim().to_lowercase();
        let Some(last) = folded.split_whitespace().last() else {
            return Vec::new();
        };
        let others: Vec<&str> = folded.split_whitespace().rev().skip(1).collect();
        let finder = Finder::new(last.as_bytes());
        let mut best = BinaryHeap::with_capacity(limit);
        let mut next = 0;
        for position in finder.find_iter(&self.lower) {
            let Some(index) = self.match_index(next, position) else {
                continue;
            };
            next = index + 1;
            let entry = &self.entries[index];
            let candidate = Candidate {
                name: self.lower(index),
                query: folded.as_bytes(),
                last: last.as_bytes(),
                at: position - entry.lower as usize,
                others: &others,
                depth: entry.depth,
                age: now - entry.modified / 1_000_000_000,
            };
            let Some(points) = score(&candidate, |token| {
                self.ancestors(index)
                    .any(|ancestor| memchr::memmem::find(self.lower(ancestor), token).is_some())
            }) else {
                continue;
            };
            let hit = Scored { points, index };
            if best.len() < limit {
                best.push(hit);
            } else if let Some(mut worst) = best.peek_mut()
                && hit < *worst
            {
                *worst = hit;
            }
        }
        best.into_sorted_vec()
            .into_iter()
            .filter_map(|Scored { index, points }| {
                Some(Hit {
                    path: self.path(index).into_os_string().into_string().ok()?,
                    folder: self.entries[index].folder,
                    score: points,
                })
            })
            .collect()
    }
}
