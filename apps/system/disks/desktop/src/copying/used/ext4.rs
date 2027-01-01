use std::fs::File;
use std::io;
use std::ops::Range;

use super::{marked, read, u16_at, u32_at};

const MAGIC: u16 = 0xef53;
const CLEAN: u16 = 1;
const NEEDS_RECOVERY: u32 = 0x4;
const JOURNAL_ONLY: u32 = 0x8;
const SCATTERED_DESCRIPTORS: u32 = 0x10;
const WIDE: u32 = 0x80;
const SPARSE_BACKUPS: u32 = 0x1;
const CLUSTERED: u32 = 0x200;
const BITMAP_UNWRITTEN: u16 = 0x2;

/// Whether a block group starts with a copy of the superblock.
fn backed_up(group: u64) -> bool {
    let power_of = |base: u64| {
        let mut power = base;
        while power < group {
            power *= base;
        }
        power == group
    };
    group < 2 || power_of(3) || power_of(5) || power_of(7)
}

pub fn used(partition: &File) -> io::Result<Option<Vec<Range<u64>>>> {
    let superblock = read(partition, 1024, 1024)?;
    let (incompatible, read_only) = (u32_at(&superblock, 96), u32_at(&superblock, 100));
    if u16_at(&superblock, 56) != MAGIC
        || u16_at(&superblock, 58) != CLEAN
        || incompatible & (NEEDS_RECOVERY | JOURNAL_ONLY | SCATTERED_DESCRIPTORS) != 0
        || read_only & CLUSTERED != 0
    {
        return Ok(None);
    }
    let wide = incompatible & WIDE != 0;
    let high = |bytes: &[u8], at: usize| {
        if wide {
            u64::from(u32_at(bytes, at)) << 32
        } else {
            0
        }
    };
    let blocks = u64::from(u32_at(&superblock, 4)) | high(&superblock, 0x150);
    let first = u64::from(u32_at(&superblock, 20));
    let block = 1024_u64 << u32_at(&superblock, 24);
    let per_group = u64::from(u32_at(&superblock, 32));
    let inodes = u64::from(u32_at(&superblock, 40)) * u64::from(u16_at(&superblock, 88));
    let descriptor = if wide {
        usize::from(u16_at(&superblock, 254))
    } else {
        32
    };
    if descriptor < if wide { 64 } else { 32 } {
        return Ok(None);
    }
    let groups = (blocks - first).div_ceil(per_group);
    let table = read(partition, (first + 1) * block, groups as usize * descriptor)?;
    let head =
        1 + (groups * descriptor as u64).div_ceil(block) + u64::from(u16_at(&superblock, 206));
    let inode_table = inodes.div_ceil(block);

    let mut spans = vec![Range {
        start: 0,
        end: (first + head) * block,
    }];
    for (group, descriptor) in (0..).zip(table.chunks_exact(descriptor)) {
        let start = first + group * per_group;
        let count = per_group.min(blocks - start);
        let address =
            |low: usize, top: usize| u64::from(u32_at(descriptor, low)) | high(descriptor, top);
        let bitmap = address(0, 32);
        for (at, length) in [
            (bitmap, 1),
            (address(4, 36), 1),
            (address(8, 40), inode_table),
        ] {
            spans.push(at * block..(at + length) * block);
        }
        if u16_at(descriptor, 18) & BITMAP_UNWRITTEN == 0 {
            let bitmap = read(partition, bitmap * block, block as usize)?;
            marked(&bitmap, count, start * block, block, &mut spans);
        } else if read_only & SPARSE_BACKUPS == 0 || backed_up(group) {
            spans.push(start * block..(start + head.min(count)) * block);
        }
    }
    Ok(Some(spans))
}
