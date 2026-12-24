mod score;
mod snapshot;

use std::collections::BinaryHeap;
use std::path::PathBuf;
use std::sync::Arc;

use memchr::memmem::Finder;

use score::{Candidate, Scored, score};

struct Entry {
    lower: u32,
    directory: u16,
    depth: u8,
    folder: bool,
    modified: i64,
}

struct Directory {
    id: u32,
    revision: u64,
    count: u32,
    parent: Option<(u32, u32)>,
    depth: u8,
    segment: u32,
    start: u32,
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
    directories: Vec<Directory>,
    segments: Vec<Segment>,
}

struct Segment {
    first: usize,
    base: usize,
    batch: Arc<Batch>,
}

struct Batch {
    directories: usize,
    names: Vec<u32>,
    lower: Vec<u8>,
    entries: Vec<Entry>,
}

impl Batch {
    fn lower(&self, index: usize) -> &[u8] {
        let end = self
            .entries
            .get(index + 1)
            .map_or(self.lower.len(), |next| next.lower as usize)
            - 1;
        &self.lower[self.entries[index].lower as usize..end]
    }

    fn match_index(&self, next: usize, position: usize) -> Option<usize> {
        let before = |entry: &Entry| entry.lower as usize <= position;
        let remaining = &self.entries[next..];
        if !remaining.first().is_some_and(before) {
            return None;
        }
        if !remaining.get(1).is_some_and(before) {
            return Some(next);
        }
        let mut span = 2;
        while remaining.get(span).is_some_and(before) {
            span *= 2;
        }
        let through = remaining[..span.min(remaining.len())].partition_point(before);
        Some(next + through - 1)
    }
}

impl Names {
    fn ancestors(&self, dir: usize) -> impl Iterator<Item = (&Directory, &Batch, usize)> + '_ {
        let mut parent = self.directories[dir].parent;
        std::iter::from_fn(move || {
            let (folder, entry) = parent?;
            let dir = &self.directories[folder as usize];
            parent = dir.parent;
            Some((
                dir,
                &*self.segments[dir.segment as usize].batch,
                (dir.start + entry) as usize,
            ))
        })
    }

    fn name<'a>(dir: &'a Directory, batch: &Batch, index: usize) -> &'a str {
        dir.names[batch.names[index] as usize..]
            .split_once('\0')
            .unwrap()
            .0
    }

    fn hit(&self, Scored { index, points }: Scored) -> Option<Hit> {
        let segment = &self.segments[self.segments.partition_point(|s| s.base <= index) - 1];
        let i = index - segment.base;
        let entry = &segment.batch.entries[i];
        let dir = segment.first + entry.directory as usize;
        let mut parts: Vec<_> = self
            .ancestors(dir)
            .map(|(dir, batch, entry)| Self::name(dir, batch, entry))
            .collect();
        parts.reverse();
        let mut path = self.root.clone();
        path.extend(parts);
        path.push(Self::name(&self.directories[dir], &segment.batch, i));
        Some(Hit {
            path: path.into_os_string().into_string().ok()?,
            folder: entry.folder,
            score: points,
        })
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
        for segment in &self.segments {
            let batch = &segment.batch;
            let mut next = 0;
            let mut last_parent = None;
            for position in finder.find_iter(&batch.lower) {
                let Some(index) = batch.match_index(next, position) else {
                    continue;
                };
                next = index + 1;
                let entry = &batch.entries[index];
                let candidate = Candidate {
                    name: batch.lower(index),
                    query: folded.as_bytes(),
                    last: last.as_bytes(),
                    at: position - entry.lower as usize,
                    others: &others,
                    depth: entry.depth,
                    age: now - entry.modified,
                };
                let Some(points) = score(&candidate, |token| {
                    if others.len() == 1
                        && let Some((directory, found)) = last_parent
                        && directory == entry.directory
                    {
                        return found;
                    }
                    let found = self
                        .ancestors(segment.first + entry.directory as usize)
                        .any(|(_, parent, entry)| {
                            memchr::memmem::find(parent.lower(entry), token).is_some()
                        });
                    last_parent = Some((entry.directory, found));
                    found
                }) else {
                    continue;
                };
                let hit = Scored {
                    points,
                    index: segment.base + index,
                };
                if best.len() < limit {
                    best.push(hit);
                } else if let Some(mut worst) = best.peek_mut()
                    && hit < *worst
                {
                    *worst = hit;
                }
            }
        }
        best.into_sorted_vec()
            .into_iter()
            .filter_map(|item| self.hit(item))
            .collect()
    }
}
