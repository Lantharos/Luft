use std::cmp::Reverse;
use std::collections::HashMap;

use super::extract::{Format, indexed_bytes};

const TOTAL: u64 = 512 << 20;
const PER_REPOSITORY: u64 = 64 << 20;
const SLACK: u64 = 4;

pub struct Candidate {
    pub id: u32,
    pub repository: Option<u32>,
    pub modified: i64,
    pub size: u64,
    pub format: Format,
}

/// How much text the index holds, altogether and of each repository.
#[derive(Default)]
pub struct Usage {
    total: u64,
    repositories: HashMap<u32, u64>,
}

impl Usage {
    fn of(&self, repository: Option<u32>) -> u64 {
        repository
            .and_then(|repository| self.repositories.get(&repository).copied())
            .unwrap_or(0)
    }

    fn fits(&self, repository: Option<u32>, bytes: u64) -> bool {
        self.total + bytes <= TOTAL && self.of(repository) + bytes <= PER_REPOSITORY
    }

    pub fn change(&mut self, repository: Option<u32>, before: u64, after: u64) {
        let moved = |bytes: u64| (bytes + after).saturating_sub(before);
        self.total = moved(self.total);
        if let Some(repository) = repository {
            let bytes = self.repositories.entry(repository).or_default();
            *bytes = moved(*bytes);
        }
    }

    pub fn overflows(&self, repository: Option<u32>) -> bool {
        self.total > TOTAL + TOTAL / SLACK
            || self.of(repository) > PER_REPOSITORY + PER_REPOSITORY / SLACK
    }
}

/// The files whose text fits: those outside repositories first, then the ones
/// changed last.
pub fn choose(mut files: Vec<Candidate>) -> Vec<Candidate> {
    files.sort_unstable_by_key(|file| (file.repository.is_some(), Reverse(file.modified)));
    let mut usage = Usage::default();
    files.retain(|file| {
        indexed_bytes(file.format, file.size)
            .filter(|&bytes| usage.fits(file.repository, bytes))
            .inspect(|&bytes| usage.change(file.repository, 0, bytes))
            .is_some()
    });
    files
}

#[cfg(test)]
mod tests {
    use super::*;

    fn candidate(id: u32, repository: Option<u32>, modified: i64) -> Candidate {
        Candidate {
            id,
            repository,
            modified,
            size: 1 << 19,
            format: Format::Text,
        }
    }

    fn ids(files: &[Candidate]) -> Vec<u32> {
        files.iter().map(|file| file.id).collect()
    }

    #[test]
    fn a_huge_repository_keeps_its_newest_files_and_leaves_room_for_others() {
        let huge = (0..1000).map(|id| candidate(id, Some(1), i64::from(id)));
        let other = (1000..1010).map(|id| candidate(id, Some(2), 0));

        let mut chosen = ids(&choose(huge.chain(other).collect()));

        chosen.sort_unstable();
        assert_eq!(chosen, (872..1010).collect::<Vec<_>>());
    }

    #[test]
    fn old_documents_come_before_new_source_code() {
        let sources = (0..2000).map(|id| candidate(id, Some(id / 100), 1000));
        let documents = (2000..2100).map(|id| candidate(id, None, -i64::from(id)));

        let chosen = ids(&choose(sources.chain(documents).collect()));

        assert_eq!(chosen.len(), 1024);
        assert_eq!(chosen[..100], (2000..2100).collect::<Vec<_>>());
    }
}
