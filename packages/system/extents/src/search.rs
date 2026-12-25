use std::io;
use std::os::fd::{AsFd, AsRawFd};

const TREE_SEARCH: libc::c_ulong = 0xC070_9411;
const ARGUMENTS: usize = size_of::<Arguments>();
const HEADER: usize = 32;
const LARGEST_ITEM: usize = 64 << 10;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Key {
    pub object: u64,
    pub kind: u8,
    pub offset: u64,
}

impl Key {
    pub const LAST: Self = Self {
        object: u64::MAX,
        kind: u8::MAX,
        offset: u64::MAX,
    };

    fn next(self) -> Option<Self> {
        if let Some(offset) = self.offset.checked_add(1) {
            return Some(Self { offset, ..self });
        }
        if let Some(kind) = self.kind.checked_add(1) {
            return Some(Self {
                kind,
                offset: 0,
                ..self
            });
        }
        self.object.checked_add(1).map(|object| Self {
            object,
            kind: 0,
            offset: 0,
        })
    }
}

#[repr(C)]
struct Arguments {
    tree: u64,
    first_object: u64,
    last_object: u64,
    first_offset: u64,
    last_offset: u64,
    first_transaction: u64,
    last_transaction: u64,
    first_kind: u32,
    last_kind: u32,
    items: u32,
    unused: u32,
    reserved: [u64; 4],
    room: u64,
}

pub fn u64_at(bytes: &[u8], at: usize) -> u64 {
    u64::from_le_bytes(bytes[at..at + 8].try_into().unwrap())
}

pub fn u32_at(bytes: &[u8], at: usize) -> u32 {
    u32::from_le_bytes(bytes[at..at + 4].try_into().unwrap())
}

pub struct Search {
    buffer: Vec<u64>,
}

impl Search {
    pub fn new(room: usize) -> Self {
        Self {
            buffer: vec![0; (ARGUMENTS + room).div_ceil(8)],
        }
    }

    pub fn each(
        &mut self,
        volume: impl AsFd,
        tree: u64,
        mut from: Key,
        to: Key,
        mut visit: impl FnMut(Key, &[u8]),
    ) -> io::Result<()> {
        let volume = volume.as_fd().as_raw_fd();
        let room = self.buffer.len() * 8 - ARGUMENTS;
        loop {
            let arguments = self.buffer.as_mut_ptr().cast::<Arguments>();
            unsafe {
                arguments.write(Arguments {
                    tree,
                    first_object: from.object,
                    last_object: to.object,
                    first_offset: from.offset,
                    last_offset: to.offset,
                    first_transaction: 0,
                    last_transaction: u64::MAX,
                    first_kind: from.kind.into(),
                    last_kind: to.kind.into(),
                    items: u32::MAX,
                    unused: 0,
                    reserved: [0; 4],
                    room: room as u64,
                });
                if libc::ioctl(volume, TREE_SEARCH as _, arguments) != 0 {
                    return Err(io::Error::last_os_error());
                }
            }
            let items = unsafe { (*arguments).items };
            let found = unsafe {
                std::slice::from_raw_parts(self.buffer.as_ptr().cast::<u8>().add(ARGUMENTS), room)
            };
            let mut at = 0;
            let mut last = None;
            for _ in 0..items {
                let header = &found[at..at + HEADER];
                let key = Key {
                    object: u64_at(header, 8),
                    offset: u64_at(header, 16),
                    kind: u32_at(header, 24) as u8,
                };
                let length = u32_at(header, 28) as usize;
                at += HEADER;
                visit(key, &found[at..at + length]);
                at += length;
                last = Some(key);
            }
            let Some(next) = last
                .filter(|_| room - at < HEADER + LARGEST_ITEM)
                .and_then(Key::next)
            else {
                return Ok(());
            };
            from = next;
        }
    }
}
