use std::collections::HashMap;
use std::sync::Arc;

use crate::index::tree::{Kind, ROOT, Tree};

use super::{Batch, Directory, Entry, Names, Segment};

const BATCH_SIZE: usize = 16384;

impl Names {
    pub fn update(&self, tree: &Tree) -> Self {
        let mut directories = Vec::with_capacity(self.directories.len());
        let mut stack = vec![(ROOT, None, 0u8)];
        while let Some((id, parent, depth)) = stack.pop() {
            let Some(folder) = tree.folder(id) else {
                continue;
            };
            if folder.excluded || folder.children.is_empty() {
                continue;
            }
            let dir = directories.len() as u32;
            stack.extend(
                folder
                    .branches
                    .iter()
                    .map(|&(entry, child)| (child, Some((dir, entry)), depth.saturating_add(1))),
            );
            directories.push(Directory {
                id,
                revision: folder.revision,
                count: folder.children.len() as u32,
                parent,
                depth,
                names: folder.names.clone(),
                segment: 0,
                start: 0,
            });
        }
        let cached: HashMap<_, _> = self
            .segments
            .iter()
            .map(|segment| (self.directories[segment.first].id, segment))
            .collect();
        let mut segments = Vec::with_capacity(self.segments.len());
        let mut first = 0;
        let mut base = 0;
        while first < directories.len() {
            let next = &mut directories[first..];
            let batch = if let Some(old) = cached.get(&next[0].id)
                && self.same(old, next)
            {
                old.batch.clone()
            } else {
                Arc::new(Batch::build(tree, next, &cached))
            };
            let mut offset = 0;
            for dir in &mut next[..batch.directories] {
                dir.segment = segments.len() as u32;
                dir.start = offset;
                offset += dir.count;
            }
            let segment = Segment { base, first, batch };
            first += segment.batch.directories;
            base += segment.batch.entries.len();
            segments.push(segment);
        }
        Self {
            root: tree.root.clone(),
            directories,
            segments,
        }
    }

    fn same(&self, segment: &Segment, dirs: &[Directory]) -> bool {
        let len = segment.batch.directories;
        len <= dirs.len()
            && self.directories[segment.first..segment.first + len]
                .iter()
                .zip(dirs)
                .all(|(was, now)| {
                    was.id == now.id && was.revision == now.revision && was.depth == now.depth
                })
    }
}

impl Batch {
    fn build(tree: &Tree, dirs: &[Directory], cached: &HashMap<u32, &Segment>) -> Self {
        let mut count = 0;
        let mut bytes = 0;
        let mut len = 0;
        let limit = if cached.is_empty() {
            BATCH_SIZE
        } else {
            2 * BATCH_SIZE
        };
        for dir in dirs {
            if count >= limit || (count >= BATCH_SIZE / 2 && cached.contains_key(&dir.id)) {
                break;
            }
            count += dir.count as usize;
            bytes += dir.names.len();
            len += 1;
        }
        let mut entries = Vec::with_capacity(count);
        let mut lower = Vec::with_capacity(bytes);
        let mut names = Vec::with_capacity(count);
        for (directory, dir) in dirs[..len].iter().enumerate() {
            let directory = u16::try_from(directory)
                .expect("a batch contains at most twice the target number of directories");
            for &child in &tree.folder(dir.id).unwrap().children {
                let node = &tree.nodes[child as usize];
                let name = node.name_in(&dir.names);
                names.push(node.name.start);
                entries.push(Entry {
                    lower: lower.len() as u32,
                    directory,
                    depth: dir.depth,
                    folder: matches!(node.kind, Kind::Folder(_)),
                    modified: node.modified / 1_000_000_000,
                });
                if name.is_ascii() {
                    lower.extend_from_slice(name.as_bytes());
                } else {
                    lower.extend(name.to_lowercase().bytes());
                }
                lower.push(0);
            }
        }
        lower.make_ascii_lowercase();
        Self {
            lower,
            entries,
            directories: len,
            names,
        }
    }
}
