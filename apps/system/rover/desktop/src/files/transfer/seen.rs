use std::fs::{self, Metadata};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::Path;

use walkdir::WalkDir;

/// What a copy was made from: a sum over every file, folder and link it
/// carried, so an original with anything newer or skipped in it can be told
/// apart before it's removed.
#[derive(Clone, Copy, Default, PartialEq, Eq)]
pub(super) struct Seen(u64);

impl Seen {
    pub fn add(&mut self, path: &Path, metadata: &Metadata) {
        if !metadata.is_file() && !metadata.is_dir() && !metadata.is_symlink() {
            return;
        }
        let mut hasher = DefaultHasher::new();
        path.hash(&mut hasher);
        if metadata.is_file() {
            metadata.len().hash(&mut hasher);
            metadata.modified().ok().hash(&mut hasher);
        }
        self.0 = self.0.wrapping_add(hasher.finish());
    }

    pub fn is_all_of(self, original: &Path) -> bool {
        let mut now = Self::default();
        for entry in WalkDir::new(original).follow_root_links(false) {
            let Ok(entry) = entry else {
                return false;
            };
            let Ok(metadata) = fs::symlink_metadata(entry.path()) else {
                return false;
            };
            now.add(entry.path(), &metadata);
        }
        now == self
    }
}
