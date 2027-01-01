use std::fs::File;
use std::io;
use std::ops::Range;

use super::{marked, read, u16_at, u32_at, u64_at};

const IN_USE: u16 = 0x2;
const LAST_CLUSTER: u32 = 0xffff_fff7;
const ENTRY: usize = 32;
const BITMAP: u8 = 0x81;
const END: u8 = 0;
const LARGEST_FOLDER: u64 = 256 * 1024 * 1024;

struct Layout<'a> {
    partition: &'a File,
    table: u64,
    heap: u64,
    cluster: u64,
    clusters: u32,
}

impl Layout<'_> {
    /// The clusters that follow one another from `first`, up to `most` bytes of them.
    fn chain(&self, first: u32, most: u64) -> io::Result<Vec<u8>> {
        let mut bytes = Vec::new();
        let mut next = first;
        while (2..LAST_CLUSTER).contains(&next) && (bytes.len() as u64) < most {
            if next - 2 >= self.clusters {
                return Err(io::ErrorKind::InvalidData.into());
            }
            let at = self.heap + u64::from(next - 2) * self.cluster;
            bytes.extend(read(self.partition, at, self.cluster as usize)?);
            next = u32_at(
                &read(self.partition, self.table + u64::from(next) * 4, 4)?,
                0,
            );
        }
        Ok(bytes)
    }
}

pub fn used(partition: &File) -> io::Result<Option<Vec<Range<u64>>>> {
    let boot = read(partition, 0, 512)?;
    if &boot[3..11] != b"EXFAT   " || u16_at(&boot, 106) & IN_USE != 0 || boot[110] != 1 {
        return Ok(None);
    }
    let sector = 1_u64 << boot[108];
    let layout = Layout {
        partition,
        table: u64::from(u32_at(&boot, 80)) * sector,
        heap: u64::from(u32_at(&boot, 88)) * sector,
        cluster: sector << boot[109],
        clusters: u32_at(&boot, 92),
    };
    let count = u64::from(layout.clusters);
    let root = layout.chain(u32_at(&boot, 96), LARGEST_FOLDER)?;
    let Some(entry) = root
        .as_chunks::<ENTRY>()
        .0
        .iter()
        .take_while(|entry| entry[0] != END)
        .find(|entry| entry[0] == BITMAP)
    else {
        return Ok(None);
    };
    let bitmap = layout.chain(u32_at(entry, 20), u64_at(entry, 24))?;
    if (bitmap.len() as u64) < count.div_ceil(8) {
        return Ok(None);
    }
    let mut spans = vec![Range {
        start: 0,
        end: layout.heap,
    }];
    marked(&bitmap, count, layout.heap, layout.cluster, &mut spans);
    Ok(Some(spans))
}
