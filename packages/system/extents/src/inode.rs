use std::io;
use std::os::fd::AsFd;

use crate::search::{Key, Search, u32_at, u64_at};

const INODE_ITEM: u8 = 1;
const XATTR_ITEM: u8 = 24;
const DIR_INDEX: u8 = 96;
const EXTENT_DATA: u8 = 108;
const ROOT_ITEM: u8 = 132;
const ITEM_HEADER: u64 = 25;
const NAME_AT: usize = 30;
const FIRST_IN_TREE: u64 = 256;
const DIRECTORY: u8 = 2;
const INLINE: u8 = 0;
const REGULAR: u8 = 1;
const ROOM: usize = 128 << 10;
const LEAST_RELEASED: u64 = 1 << 20;
const SET_ID: u32 = 0o6000;
const IMMUTABLE: u64 = 1 << 6;
const APPEND: u64 = 1 << 7;
const VERITY: u64 = 1 << 32;

/// Data as it lies on the disk: an extent of `bytes` that holds `expanded` bytes once
/// decompressed, of which a file uses the ones from `offset`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Stored {
    pub start: u64,
    pub offset: u64,
    pub bytes: u64,
    pub expanded: u64,
}

/// A stretch of a file that holds data. One without `stored` lies among the metadata.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Extent {
    pub at: u64,
    pub length: u64,
    pub stored: Option<Stored>,
}

#[derive(Default)]
pub struct Inode {
    pub size: u64,
    pub links: u32,
    pub allocated: u64,
    pub extents: Vec<Extent>,
    pub(crate) metadata: u64,
    mode: u32,
    flags: u64,
    capability: bool,
}

impl Inode {
    /// Whether a copied file can be emptied to make room and still be compared with its copy:
    /// emptying changes the mode and capabilities of a program that gains rights.
    pub fn releasable(&self) -> bool {
        self.links == 1
            && self.allocated >= LEAST_RELEASED
            && self.mode & SET_ID == 0
            && self.flags & (IMMUTABLE | APPEND | VERITY) == 0
            && !self.capability
    }
}

pub(crate) struct Child {
    pub tree: u64,
    pub inode: u64,
    pub directory: bool,
}

pub struct Reader(Search);

impl Default for Reader {
    fn default() -> Self {
        Self(Search::new(ROOM))
    }
}

fn extent(at: u64, item: &[u8]) -> Option<Extent> {
    if item[20] == INLINE {
        return Some(Extent {
            at,
            length: u64_at(item, 8),
            stored: None,
        });
    }
    let start = u64_at(item, 21);
    (item[20] == REGULAR && start != 0).then(|| Extent {
        at,
        length: u64_at(item, 45),
        stored: Some(Stored {
            start,
            offset: u64_at(item, 37),
            bytes: u64_at(item, 29),
            expanded: u64_at(item, 8),
        }),
    })
}

impl Reader {
    /// The file `number` in the subvolume `volume` was opened from.
    pub fn inode(&mut self, volume: impl AsFd, number: u64) -> io::Result<Inode> {
        self.read(volume, 0, number, |_| ())
    }

    pub(crate) fn read(
        &mut self,
        volume: impl AsFd,
        tree: u64,
        number: u64,
        mut child: impl FnMut(Child),
    ) -> io::Result<Inode> {
        let mut inode = Inode::default();
        let first = Key {
            object: number,
            kind: 0,
            offset: 0,
        };
        let last = Key {
            object: number,
            ..Key::LAST
        };
        self.0.each(volume, tree, first, last, |key, item| {
            inode.metadata += ITEM_HEADER + item.len() as u64;
            match key.kind {
                INODE_ITEM => {
                    inode.size = u64_at(item, 16);
                    inode.allocated = u64_at(item, 24);
                    inode.links = u32_at(item, 40);
                    inode.mode = u32_at(item, 52);
                    inode.flags = u64_at(item, 64);
                }
                XATTR_ITEM => {
                    inode.capability |= item[NAME_AT..].starts_with(b"security.capability");
                }
                DIR_INDEX => {
                    let object = u64_at(item, 0);
                    let subvolume = item[8] == ROOT_ITEM;
                    child(Child {
                        tree: if subvolume { object } else { tree },
                        inode: if subvolume { FIRST_IN_TREE } else { object },
                        directory: item[NAME_AT - 1] == DIRECTORY,
                    });
                }
                EXTENT_DATA => inode.extents.extend(extent(key.offset, item)),
                _ => {}
            }
        })?;
        Ok(inode)
    }
}
