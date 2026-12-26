use std::io;
use std::os::fd::AsFd;

use crate::search::{Key, Search, u64_at};

const EXTENT_TREE: u64 = 2;
const EXTENT_ITEM: u8 = 168;
const HOLDS_DATA: u64 = 1;
const ROOM: usize = 4 << 20;

/// The extents several places in the file system use, with how often each is used.
#[derive(Default)]
pub struct Shared(Vec<(u64, u64)>);

impl Shared {
    pub fn read(volume: impl AsFd) -> io::Result<Self> {
        let mut shared = Vec::new();
        let first = Key {
            object: 0,
            kind: 0,
            offset: 0,
        };
        Search::new(ROOM).each(volume, EXTENT_TREE, first, Key::LAST, |key, item| {
            if key.kind != EXTENT_ITEM || u64_at(item, 16) & HOLDS_DATA == 0 {
                return;
            }
            let uses = u64_at(item, 0);
            if uses > 1 {
                shared.push((key.object, uses));
            }
        })?;
        Ok(Self(shared))
    }

    pub fn uses(&self, start: u64) -> u64 {
        self.0
            .binary_search_by_key(&start, |(start, _)| *start)
            .map_or(1, |index| self.0[index].1)
    }
}
