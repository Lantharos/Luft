use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use luft_extents::{Extent, Shared};
use serde::{Deserialize, Serialize};

const SECTOR: u64 = 4096;

/// Data other files may share, and where a file holds it.
#[derive(Clone, Copy, Serialize, Deserialize)]
pub(super) struct Placed {
    start: u64,
    offset: u64,
    at: u64,
    length: u64,
    nocow: bool,
}

pub(super) struct Piece {
    pub at: u64,
    pub length: u64,
    pub cloned: Option<(PathBuf, u64)>,
}

struct Place {
    file: usize,
    at: u64,
    length: u64,
}

#[derive(Default)]
struct Copied {
    files: Vec<PathBuf>,
    places: BTreeMap<(u64, bool, u64), Place>,
}

/// Where the copy already holds the data that several files of the source share.
pub(super) struct Clones {
    shared: Shared,
    copied: Mutex<Copied>,
}

fn add(pieces: &mut Vec<Piece>, at: u64, length: u64) {
    if let Some(last) = pieces.last_mut()
        && last.cloned.is_none()
        && last.at + last.length == at
    {
        last.length += length;
        return;
    }
    pieces.push(Piece {
        at,
        length,
        cloned: None,
    });
}

impl Copied {
    fn covering(&self, wanted: &Placed) -> Option<(&Place, u64, u64)> {
        let first = (wanted.start, wanted.nocow, 0);
        let last = (wanted.start, wanted.nocow, wanted.offset);
        let ((_, _, offset), place) = self.places.range(first..=last).next_back()?;
        let skipped = wanted.offset - offset;
        let inline = place.at == 0 && place.length <= SECTOR && wanted.at > 0;
        (skipped < place.length && !inline)
            .then(|| (place, place.at + skipped, place.length - skipped))
    }

    fn uncovered(&self, wanted: &Placed) -> u64 {
        let end = (wanted.start, wanted.nocow, wanted.offset + wanted.length);
        self.places
            .range((wanted.start, wanted.nocow, wanted.offset + 1)..end)
            .next()
            .map_or(wanted.length, |(key, _)| key.2 - wanted.offset)
    }

    fn place(&mut self, mut wanted: Placed, file: &mut Option<usize>, to: &Path) -> Vec<Piece> {
        let mut pieces = Vec::new();
        while wanted.length > 0 {
            let cloned = self.covering(&wanted).and_then(|(place, from, held)| {
                let length = if wanted.length <= held {
                    wanted.length.next_multiple_of(SECTOR).min(held)
                } else {
                    held / SECTOR * SECTOR
                };
                (length > 0).then(|| (self.files[place.file].clone(), from, length))
            });
            let done = if let Some((path, from, length)) = cloned {
                pieces.push(Piece {
                    at: wanted.at,
                    length,
                    cloned: Some((path, from)),
                });
                length.min(wanted.length)
            } else {
                let length = self.uncovered(&wanted);
                let file = *file.get_or_insert_with(|| {
                    self.files.push(to.to_owned());
                    self.files.len() - 1
                });
                self.places.insert(
                    (wanted.start, wanted.nocow, wanted.offset),
                    Place {
                        file,
                        at: wanted.at,
                        length,
                    },
                );
                add(&mut pieces, wanted.at, length);
                length
            };
            wanted.at += done;
            wanted.offset += done;
            wanted.length -= done;
        }
        pieces
    }
}

impl Clones {
    pub fn new(shared: Shared) -> Self {
        Self {
            shared,
            copied: Mutex::default(),
        }
    }

    /// The parts of a file that more than one place uses. In a subvolume that's every part,
    /// since a snapshot shares whole files without counting them.
    pub fn shared_in(
        &self,
        extents: &[Extent],
        size: u64,
        nocow: bool,
        subvolume: bool,
    ) -> Vec<Placed> {
        extents
            .iter()
            .filter(|extent| extent.at < size)
            .filter_map(|extent| Some((extent, extent.stored?)))
            .filter(|(_, stored)| subvolume || self.shared.uses(stored.start) > 1)
            .map(|(extent, stored)| Placed {
                start: stored.start,
                offset: stored.offset,
                at: extent.at,
                length: extent.length.min(size - extent.at),
                nocow,
            })
            .collect()
    }

    /// How to put `to` together: what to copy, and what to clone from files copied before.
    /// Whatever it copies of `shared` is there for later files to clone.
    pub fn pieces(
        &self,
        to: &Path,
        extents: &[Extent],
        size: u64,
        shared: &[Placed],
    ) -> Vec<Piece> {
        let mut copied = (!shared.is_empty()).then(|| self.copied.lock().expect("copied extents"));
        let mut shared = shared.iter().peekable();
        let mut file = None;
        let mut pieces = Vec::with_capacity(1);
        for extent in extents.iter().filter(|extent| extent.at < size) {
            let placed = shared.next_if(|placed| placed.at == extent.at);
            let Some((copied, placed)) = copied.as_mut().zip(placed) else {
                add(&mut pieces, extent.at, extent.length.min(size - extent.at));
                continue;
            };
            for piece in copied.place(*placed, &mut file, to) {
                if piece.cloned.is_some() {
                    pieces.push(piece);
                } else {
                    add(&mut pieces, piece.at, piece.length);
                }
            }
        }
        pieces
    }

    /// Lets later files clone from `to`, a copy that was finished in an earlier run.
    pub fn learn(&self, to: &Path, shared: &[Placed]) {
        if shared.is_empty() {
            return;
        }
        let mut copied = self.copied.lock().expect("copied extents");
        let mut file = None;
        for placed in shared {
            copied.place(*placed, &mut file, to);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wanted(offset: u64, at: u64, length: u64) -> Placed {
        Placed {
            start: 1 << 30,
            offset,
            at,
            length,
            nocow: false,
        }
    }

    fn place(copied: &mut Copied, wanted: Placed, to: &str) -> Vec<(u64, u64, Option<u64>)> {
        copied
            .place(wanted, &mut None, Path::new(to))
            .into_iter()
            .map(|piece| (piece.at, piece.length, piece.cloned.map(|(_, at)| at)))
            .collect()
    }

    #[test]
    fn only_the_missing_part_of_an_extent_is_copied() {
        let mut copied = Copied::default();
        assert_eq!(
            place(&mut copied, wanted(8192, 0, 8192), "/first"),
            [(0, 8192, None)]
        );
        assert_eq!(
            place(&mut copied, wanted(0, 4096, 32768), "/second"),
            [
                (4096, 8192, None),
                (12288, 8192, Some(0)),
                (20480, 16384, None)
            ]
        );
        assert_eq!(
            place(&mut copied, wanted(4096, 0, 16384), "/third"),
            [
                (0, 4096, Some(8192)),
                (4096, 8192, Some(0)),
                (12288, 4096, Some(20480))
            ]
        );
    }

    #[test]
    fn data_after_the_end_of_a_copied_file_is_not_cloned() {
        let mut copied = Copied::default();
        place(&mut copied, wanted(0, 0, 10000), "/short");
        assert_eq!(
            place(&mut copied, wanted(0, 0, 9000), "/shorter"),
            [(0, 10000, Some(0))]
        );
        assert_eq!(
            place(&mut copied, wanted(0, 0, 16384), "/longer"),
            [(0, 8192, Some(0)), (8192, 8192, None)]
        );
    }
}
