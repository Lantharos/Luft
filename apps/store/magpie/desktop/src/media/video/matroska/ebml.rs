use std::io::{ErrorKind, Read, Result, Seek};

pub const SEGMENT: u32 = 0x1853_8067;
pub const SEEK_HEAD: u32 = 0x114D_9B74;
pub const SEEK: u32 = 0x4DBB;
pub const SEEK_ID: u32 = 0x53AB;
pub const SEEK_POSITION: u32 = 0x53AC;
pub const CUES: u32 = 0x1C53_BB6B;
pub const CUE_POINT: u32 = 0xBB;
pub const CUE_TIME: u32 = 0xB3;
pub const CUE_TRACK_POSITIONS: u32 = 0xB7;
pub const CUE_TRACK: u32 = 0xF7;
pub const CUE_CLUSTER_POSITION: u32 = 0xF1;
pub const CUE_RELATIVE_POSITION: u32 = 0xF0;
pub const CLUSTER: u32 = 0x1F43_B675;
pub const TIMESTAMP: u32 = 0xE7;
pub const SIMPLE_BLOCK: u32 = 0xA3;
pub const BLOCK_GROUP: u32 = 0xA0;
pub const BLOCK: u32 = 0xA1;
pub const BLOCK_DURATION: u32 = 0x9B;

#[derive(Clone, Copy)]
pub struct Element {
    pub id: u32,
    pub start: u64,
    pub data: u64,
    pub end: u64,
}

/// Walks a Matroska file's elements. Moving past one skips its data without
/// reading it.
pub struct Ebml<R> {
    source: R,
    at: u64,
    pub length: u64,
}

fn invalid<T>() -> Result<T> {
    Err(ErrorKind::InvalidData.into())
}

impl<R: Read + Seek> Ebml<R> {
    pub fn new(mut source: R, length: u64) -> Result<Self> {
        source.rewind()?;
        Ok(Self {
            source,
            at: 0,
            length,
        })
    }

    pub fn at(&self) -> u64 {
        self.at
    }

    pub fn go(&mut self, to: u64) -> Result<()> {
        if to > self.length {
            return Err(ErrorKind::UnexpectedEof.into());
        }
        self.source.seek_relative(to as i64 - self.at as i64)?;
        self.at = to;
        Ok(())
    }

    fn read<const N: usize>(&mut self) -> Result<[u8; N]> {
        let mut bytes = [0; N];
        self.source.read_exact(&mut bytes)?;
        self.at += N as u64;
        Ok(bytes)
    }

    fn number(&mut self, first: u8, length: u32) -> Result<u64> {
        let mut value = u64::from(first);
        for _ in 1..length {
            value = value << 8 | u64::from(self.read::<1>()?[0]);
        }
        Ok(value)
    }

    pub fn variable(&mut self) -> Result<u64> {
        let [first] = self.read()?;
        let length = first.leading_zeros() + 1;
        if length > 8 {
            return invalid();
        }
        Ok(self.number(first, length)? & !(1 << (7 * length)))
    }

    /// Reads the header of the element here and stays at the start of its data.
    /// An element that doesn't say how long it is lasts until the end.
    pub fn next(&mut self) -> Result<Element> {
        let start = self.at;
        let [first] = self.read()?;
        let length = first.leading_zeros() + 1;
        if length > 4 {
            return invalid();
        }
        let id = self.number(first, length)? as u32;
        let size_at = self.at;
        let size = self.variable()?;
        let data = self.at;
        let unknown = size == (1 << (7 * (data - size_at))) - 1;
        let end = if unknown {
            self.length
        } else {
            data.saturating_add(size)
        };
        Ok(Element {
            id,
            start,
            data,
            end,
        })
    }

    pub fn children(
        &mut self,
        parent: Element,
        mut visit: impl FnMut(&mut Self, Element) -> Result<()>,
    ) -> Result<()> {
        self.go(parent.data)?;
        while self.at < parent.end {
            let child = self.next()?;
            visit(self, child)?;
            self.go(child.end)?;
        }
        Ok(())
    }

    pub fn unsigned(&mut self, element: Element) -> Result<u64> {
        let length = element.end - element.data;
        if length > 8 {
            return invalid();
        }
        self.number(0, length as u32 + 1)
    }

    pub fn timecode(&mut self) -> Result<i16> {
        self.read().map(i16::from_be_bytes)
    }

    pub fn flags(&mut self) -> Result<u8> {
        self.read().map(|[flags]| flags)
    }

    pub fn rest(&mut self, element: Element, limit: u64) -> Result<Vec<u8>> {
        let length = element.end.saturating_sub(self.at);
        if length > limit {
            return invalid();
        }
        let mut data = vec![0; length as usize];
        self.source.read_exact(&mut data)?;
        self.at += length;
        Ok(data)
    }
}
