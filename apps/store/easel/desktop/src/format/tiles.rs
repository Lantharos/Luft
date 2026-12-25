use std::io::{Read, Write};

use luft_i18n::t;
use rayon::prelude::*;

use super::TILE;
use crate::files::failed;
use crate::l10n::L10N;

const MAGIC: &[u8; 4] = b"ETIL";
const VERSION: u16 = 1;
const LEVEL: i32 = 2;
const HEADER: usize = 12;
const ENTRY: usize = 8;
const AT_ONCE: usize = 32;

pub struct Tile {
    pub index: u32,
    pub frame: Vec<u8>,
}

pub fn compress(indices: &[u32], raw: &[u8], tile_bytes: usize) -> Result<Vec<Tile>, String> {
    if raw.len() != indices.len() * tile_bytes {
        return Err(short());
    }
    indices
        .par_iter()
        .zip(raw.par_chunks(tile_bytes))
        .map(|(&index, pixels)| {
            zstd::bulk::compress(pixels, LEVEL)
                .map(|frame| Tile { index, frame })
                .map_err(failed)
        })
        .collect()
}

pub fn encode(tiles: &[Tile]) -> Vec<u8> {
    let frames: usize = tiles.iter().map(|tile| tile.frame.len()).sum();
    let mut out = Vec::with_capacity(HEADER + tiles.len() * ENTRY + frames);
    out.extend_from_slice(MAGIC);
    out.extend_from_slice(&VERSION.to_le_bytes());
    out.extend_from_slice(&(TILE as u16).to_le_bytes());
    out.extend_from_slice(&(tiles.len() as u32).to_le_bytes());
    for tile in tiles {
        out.extend_from_slice(&tile.index.to_le_bytes());
        out.extend_from_slice(&(tile.frame.len() as u32).to_le_bytes());
    }
    for tile in tiles {
        out.extend_from_slice(&tile.frame);
    }
    out
}

fn word(data: &[u8]) -> u32 {
    u32::from_le_bytes([data[0], data[1], data[2], data[3]])
}

fn decompress(frame: &[u8], target: &mut [u8]) -> Result<(), String> {
    let written = zstd::bulk::decompress_to_buffer(frame, target).map_err(failed)?;
    (written == target.len()).then_some(()).ok_or_else(short)
}

fn short() -> String {
    t!(L10N, "easel-error-tiles-short")
}

/// Writes the pixels of every tile in `data` to `out`, a few at a time, and
/// gives where they belong among the layer's `most` tiles.
pub fn decode(
    data: &mut impl Read,
    most: u32,
    tile_bytes: usize,
    out: &mut impl Write,
) -> Result<Vec<u32>, String> {
    let mut read = |length: usize| -> Result<Vec<u8>, String> {
        let mut bytes = vec![0; length];
        data.read_exact(&mut bytes).map_err(|_| short())?;
        Ok(bytes)
    };
    let header = read(HEADER)?;
    if header[..4] != *MAGIC || header[6..8] != (TILE as u16).to_le_bytes() {
        return Err(t!(L10N, "easel-error-not-tiles"));
    }
    let count = word(&header[8..]);
    if count > most {
        return Err(t!(L10N, "easel-error-not-tiles"));
    }
    let entries: Vec<(u32, usize)> = read(count as usize * ENTRY)?
        .as_chunks::<ENTRY>()
        .0
        .iter()
        .map(|entry| (word(entry), word(&entry[4..]) as usize))
        .collect();
    let longest = zstd::compress_bound(tile_bytes);
    if entries
        .iter()
        .any(|&(index, length)| index >= most || length > longest)
    {
        return Err(t!(L10N, "easel-error-not-tiles"));
    }
    let mut pixels = vec![0; entries.len().min(AT_ONCE) * tile_bytes];
    for batch in entries.chunks(AT_ONCE) {
        let frames = batch
            .iter()
            .map(|&(_, length)| read(length))
            .collect::<Result<Vec<_>, _>>()?;
        let pixels = &mut pixels[..batch.len() * tile_bytes];
        pixels
            .par_chunks_mut(tile_bytes)
            .zip(&frames)
            .try_for_each(|(target, frame)| decompress(frame, target))?;
        out.write_all(pixels).map_err(failed)?;
    }
    if data.read(&mut [0]).map_err(failed)? != 0 {
        return Err(t!(L10N, "easel-error-not-tiles"));
    }
    Ok(entries.into_iter().map(|(index, _)| index).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tiles_come_back_as_they_were_saved() {
        let tile_bytes = 64;
        let raw: Vec<u8> = (0..tile_bytes * 3)
            .map(|value| (value * 7 % 251) as u8)
            .collect();
        let tiles = compress(&[4, 9, 2], &raw, tile_bytes).unwrap();
        let mut pixels = Vec::new();
        let indices = decode(&mut encode(&tiles).as_slice(), 10, tile_bytes, &mut pixels).unwrap();
        assert_eq!(indices, [4, 9, 2]);
        assert_eq!(pixels, raw);
    }
}
