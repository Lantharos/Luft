pub mod open;
pub mod save;
pub mod tiles;

use serde_json::Value;

pub const MIME: &str = "application/vnd.lantharos.easel";
pub const DOCUMENT: &str = "document.json";
pub const PREVIEW: &str = "preview.png";
pub const TILE: usize = 512;
pub const TILE_BYTES: usize = TILE * TILE * 4;
pub const MASK_TILE_BYTES: usize = TILE * TILE;

const LONGEST_SIDE: u64 = 16384;
const DESCRIPTION_BYTES: usize = 512 * 1024 * 1024;

/// How many tiles a layer of `document` can have, unless it's larger than
/// Easel's documents get. A board has no layers.
fn tiles_in(document: &Value) -> Option<u32> {
    let [width, height] =
        ["width", "height"].map(|side| document[side].as_f64().unwrap_or(0.0).ceil() as u64);
    (width.max(height) <= LONGEST_SIDE)
        .then(|| (width.div_ceil(TILE as u64) * height.div_ceil(TILE as u64)) as u32)
}

fn tile_bytes(mask: bool) -> usize {
    if mask { MASK_TILE_BYTES } else { TILE_BYTES }
}
