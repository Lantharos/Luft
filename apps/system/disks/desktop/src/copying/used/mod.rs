mod exfat;
mod ext4;
mod fat32;

use std::fs::File;
use std::io;
use std::ops::Range;
use std::os::unix::fs::FileExt;

/// Gaps shorter than this are copied along, since stopping for them is slower.
const WORTH_SKIPPING: u64 = 1024 * 1024;

/// The stretches of a partition its filesystem has put something in, or all of
/// it when that can't be told for sure.
pub fn spans(partition: &File, filesystem: &str, size: u64) -> Vec<Range<u64>> {
    let found = match filesystem {
        "ext2" | "ext3" | "ext4" => ext4::used(partition),
        "exfat" => exfat::used(partition),
        "vfat" => fat32::used(partition),
        _ => Ok(None),
    };
    match found {
        Ok(Some(found)) => joined(found, size),
        Ok(None) | Err(_) => vec![Range {
            start: 0,
            end: size,
        }],
    }
}

/// Puts stretches in order, without overlaps or gaps not worth skipping.
fn joined(mut spans: Vec<Range<u64>>, size: u64) -> Vec<Range<u64>> {
    spans.sort_unstable_by_key(|span| span.start);
    let mut joined: Vec<Range<u64>> = Vec::new();
    for span in spans {
        let end = span.end.min(size);
        match joined.last_mut() {
            Some(last) if span.start <= last.end + WORTH_SKIPPING => last.end = last.end.max(end),
            _ if span.start < end => joined.push(span.start..end),
            _ => {}
        }
    }
    joined
}

fn read(file: &File, offset: u64, length: usize) -> io::Result<Vec<u8>> {
    let mut buffer = vec![0; length];
    file.read_exact_at(&mut buffer, offset)?;
    Ok(buffer)
}

fn u16_at(bytes: &[u8], at: usize) -> u16 {
    u16::from_le_bytes([bytes[at], bytes[at + 1]])
}

fn u32_at(bytes: &[u8], at: usize) -> u32 {
    u32::from_le_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]])
}

fn u64_at(bytes: &[u8], at: usize) -> u64 {
    u64::from(u32_at(bytes, at)) | u64::from(u32_at(bytes, at + 4)) << 32
}

/// Where the units marked in a bitmap are, each `unit` bytes long and the first at `start`.
fn marked(bitmap: &[u8], count: u64, start: u64, unit: u64, into: &mut Vec<Range<u64>>) {
    let set = (0..count).filter(|index| bitmap[(index / 8) as usize] & 1 << (index % 8) != 0);
    for index in set {
        extend(into, start + index * unit..start + (index + 1) * unit);
    }
}

/// Adds a stretch, as part of the last one when it follows right on it.
fn extend(spans: &mut Vec<Range<u64>>, span: Range<u64>) {
    match spans.last_mut() {
        Some(last) if last.end == span.start => last.end = span.end,
        _ => spans.push(span),
    }
}

#[cfg(test)]
mod tests;
