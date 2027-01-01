use std::fs::File;
use std::io;
use std::ops::Range;

use super::{extend, read, u16_at, u32_at};

const TABLE_CHUNK: u64 = 1024 * 1024;
const ENTRY: u32 = 0x0fff_ffff;
const DIRTY: u8 = 0x1;
const SHUT_DOWN_WELL: u32 = 0x0800_0000;

pub fn used(partition: &File) -> io::Result<Option<Vec<Range<u64>>>> {
    let boot = read(partition, 0, 512)?;
    let sector = u64::from(u16_at(&boot, 11));
    let cluster = sector * u64::from(boot[13]);
    let sectors = u64::from(u32_at(&boot, 32));
    let table_sectors = u64::from(u32_at(&boot, 36));
    if u16_at(&boot, 510) != 0xaa55
        || u16_at(&boot, 22) != 0
        || cluster == 0
        || sectors == 0
        || boot[65] & DIRTY != 0
    {
        return Ok(None);
    }
    let reserved = u64::from(u16_at(&boot, 14)) * sector;
    let data = reserved + u64::from(boot[16]) * table_sectors * sector;
    let end = 2 + (sectors * sector).saturating_sub(data) / cluster;

    let mut spans = vec![Range {
        start: 0,
        end: data,
    }];
    let mut entry = 0;
    while entry < end {
        let length = TABLE_CHUNK.min((end - entry) * 4);
        let table = read(partition, reserved + entry * 4, length as usize)?;
        if entry == 0 && u32_at(&table, 4) & SHUT_DOWN_WELL == 0 {
            return Ok(None);
        }
        for (index, bytes) in (entry..).zip(table.as_chunks::<4>().0) {
            if index >= 2 && u32_at(bytes, 0) & ENTRY != 0 {
                let start = data + (index - 2) * cluster;
                extend(&mut spans, start..start + cluster);
            }
        }
        entry += length / 4;
    }
    Ok(Some(spans))
}
