use luft_disks::partitions::Place;
use luft_i18n::t;

use super::{Opening, Partition};
use crate::l10n::L10N;

struct Known {
    key: String,
    /// Where it was before the plan began, unless the plan made it.
    before: Option<u64>,
    now: u64,
}

/// Where the partitions of a plan are while it's carried out, since others can come, go and get
/// another number meanwhile.
pub struct Places {
    pub table: String,
    known: Vec<Known>,
    encrypted: Vec<Opening>,
}

impl Places {
    pub fn new(table: String, partitions: Vec<Partition>, encrypted: Vec<Opening>) -> Self {
        let known = partitions
            .into_iter()
            .map(|Partition { key, offset }| Known {
                key,
                before: Some(offset),
                now: offset,
            });
        Self {
            table,
            known: known.collect(),
            encrypted,
        }
    }

    fn at(&self, offset: u64) -> Place {
        Place {
            table: self.table.clone(),
            offset,
        }
    }

    pub async fn block(&self, key: &str) -> Result<String, String> {
        let known = self.known.iter().find(|known| known.key == key);
        let known = known.ok_or_else(|| t!(L10N, "disks-partition-gone"))?;
        self.at(known.now).block().await
    }

    /// Where the partition is now that was at `place` before the plan began.
    pub fn now(&self, place: Place) -> Place {
        let moved = self
            .known
            .iter()
            .find(|known| place.table == self.table && known.before == Some(place.offset));
        moved.map_or(place, |known| self.at(known.now))
    }

    pub fn put(&mut self, key: &str, offset: u64) {
        match self.known.iter_mut().find(|known| known.key == key) {
            Some(known) => known.now = offset,
            None => self.known.push(Known {
                key: key.to_owned(),
                before: None,
                now: offset,
            }),
        }
    }

    /// The passphrase somebody typed for a partition.
    pub fn typed(&self, key: &str) -> Option<String> {
        let opening = self.encrypted.iter().find(|opening| opening.key == key)?;
        opening.passphrase.clone()
    }
}
