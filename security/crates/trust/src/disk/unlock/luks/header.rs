use std::fs::File;
use std::io::{self, ErrorKind};
use std::os::unix::fs::FileExt;
use std::path::Path;

use anyhow::Result;
use sha2::{Digest, Sha256};

use crate::system::host::command::Tool;

const PRIMARY: &[u8; 6] = b"LUKS\xba\xbe";
const SECONDARY: &[u8; 6] = b"SKUL\xba\xbe";
const BINARY: usize = 4096;
const VERSION: usize = 6;
const SIZE: usize = 8;
const SEQUENCE: usize = 16;
const ALGORITHM: usize = 72;
const UUID: usize = 168;
const OFFSET: usize = 256;
const CHECKSUM: usize = 448;
const SIZES: [u64; 9] = [
    0x4000, 0x8000, 0x1_0000, 0x2_0000, 0x4_0000, 0x8_0000, 0x10_0000, 0x20_0000, 0x40_0000,
];

pub enum Encryption {
    Luks1 { uuid: String },
    Luks2 { uuid: String, metadata: Vec<u8> },
}

struct Copy {
    sequence: u64,
    uuid: String,
    metadata: Vec<u8>,
}

fn u16_at(data: &[u8], at: usize) -> u16 {
    u16::from_be_bytes([data[at], data[at + 1]])
}

fn u64_at(data: &[u8], at: usize) -> u64 {
    data[at..at + 8]
        .iter()
        .fold(0, |value, byte| value << 8 | u64::from(*byte))
}

fn text(data: &[u8], at: usize, length: usize) -> String {
    let field = data[at..at + length].split(|byte| *byte == 0).next();
    String::from_utf8_lossy(field.unwrap_or_default()).into_owned()
}

fn block(source: &File, at: u64) -> io::Result<Option<Vec<u8>>> {
    let mut binary = vec![0; BINARY];
    match source.read_exact_at(&mut binary, at) {
        Ok(()) => Ok(Some(binary)),
        Err(error) if error.kind() == ErrorKind::UnexpectedEof => Ok(None),
        Err(error) => Err(error),
    }
}

/// One of the header's two copies, when it's whole.
fn copy(source: &File, at: u64, magic: &[u8; 6]) -> io::Result<Option<Copy>> {
    let Some(mut data) = block(source, at)? else {
        return Ok(None);
    };
    let size = u64_at(&data, SIZE);
    if !data.starts_with(magic)
        || u16_at(&data, VERSION) != 2
        || !SIZES.contains(&size)
        || u64_at(&data, OFFSET) != at
        || text(&data, ALGORITHM, 32) != "sha256"
    {
        return Ok(None);
    }
    data.resize(size as usize, 0);
    match source.read_exact_at(&mut data[BINARY..], at + BINARY as u64) {
        Err(error) if error.kind() == ErrorKind::UnexpectedEof => return Ok(None),
        read => read?,
    }
    let expected = data[CHECKSUM..CHECKSUM + 32].to_vec();
    data[CHECKSUM..CHECKSUM + 64].fill(0);
    if Sha256::digest(&data)[..] != expected[..] {
        return Ok(None);
    }
    let (sequence, uuid) = (u64_at(&data, SEQUENCE), text(&data, UUID, 40));
    data.drain(..BINARY);
    let end = data
        .iter()
        .position(|byte| *byte == 0)
        .unwrap_or(data.len());
    data.truncate(end);
    Ok(Some(Copy {
        sequence,
        uuid,
        metadata: data,
    }))
}

fn secondary(source: &File) -> io::Result<Option<Copy>> {
    for at in SIZES {
        if let Some(found) = copy(source, at, SECONDARY)? {
            return Ok(Some(found));
        }
    }
    Ok(None)
}

/// Reads how a volume is encrypted from its header: the newer of its two copies, or the whole
/// one when the other is damaged.
pub fn read(path: &Path) -> Result<Option<Encryption>> {
    let source = File::open(path)?;
    let Some(start) = block(&source, 0)? else {
        return Ok(None);
    };
    let marked = start.starts_with(PRIMARY);
    if marked && u16_at(&start, VERSION) == 1 {
        return Ok(Some(Encryption::Luks1 {
            uuid: text(&start, UUID, 40),
        }));
    }
    let first = copy(&source, 0, PRIMARY)?;
    let second = match &first {
        Some(_) => copy(&source, u64_at(&start, SIZE), SECONDARY)?,
        None => secondary(&source)?,
    };
    let newest = match (first, second) {
        (Some(first), Some(second)) if second.sequence > first.sequence => Some(second),
        (Some(first), _) => Some(first),
        (None, second) => second.filter(|_| marked || still_encrypted(path)),
    };
    Ok(newest.map(|copy| Encryption::Luks2 {
        uuid: copy.uuid,
        metadata: copy.metadata,
    }))
}

/// Whether a volume that lost its first header is still encrypted, or holds something else now.
fn still_encrypted(path: &Path) -> bool {
    Tool::new("cryptsetup")
        .args(["isLuks", "--type", "luks2"])
        .arg(path)
        .succeeds()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    const SPACE: usize = SIZES[0] as usize;

    fn header(magic: &[u8; 6], at: usize, sequence: u64, metadata: &str) -> Vec<u8> {
        let mut data = vec![0; SPACE];
        data[..6].copy_from_slice(magic);
        data[VERSION..VERSION + 2].copy_from_slice(&2u16.to_be_bytes());
        data[SIZE..SIZE + 8].copy_from_slice(&(SPACE as u64).to_be_bytes());
        data[SEQUENCE..SEQUENCE + 8].copy_from_slice(&sequence.to_be_bytes());
        data[ALGORITHM..ALGORITHM + 6].copy_from_slice(b"sha256");
        data[OFFSET..OFFSET + 8].copy_from_slice(&(at as u64).to_be_bytes());
        data[BINARY..BINARY + metadata.len()].copy_from_slice(metadata.as_bytes());
        let checksum = Sha256::digest(&data);
        data[CHECKSUM..CHECKSUM + 32].copy_from_slice(&checksum);
        data
    }

    fn metadata(first: Vec<u8>, second: Vec<u8>) -> Option<String> {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("volume");
        fs::write(&path, [first, second].concat()).unwrap();
        match read(&path).unwrap()? {
            Encryption::Luks2 { metadata, .. } => Some(String::from_utf8(metadata).unwrap()),
            Encryption::Luks1 { .. } => None,
        }
    }

    #[test]
    fn takes_the_newer_whole_copy() {
        let first = header(PRIMARY, 0, 4, "{\"new\":1}");
        let second = header(SECONDARY, SPACE, 3, "{\"old\":1}");
        assert_eq!(
            metadata(first.clone(), second.clone()).as_deref(),
            Some("{\"new\":1}")
        );
        let mut cut_off = first;
        cut_off[BINARY + 1] ^= 1;
        assert_eq!(metadata(cut_off, second).as_deref(), Some("{\"old\":1}"));
    }
}
