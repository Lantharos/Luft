use luft_i18n::t;
use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

use serde::Serialize;
use serde_json::Value;
use specta::Type;
use zip::ZipArchive;

use super::{DOCUMENT, MASK_TILE_BYTES, MIME, PREVIEW, TILE_BYTES, tiles};
use crate::files::{cache_file, failed};
use crate::l10n::L10N;

#[derive(Serialize, Type)]
pub struct LayerPixels {
    layer: String,
    file: String,
    indices: Vec<u32>,
    mask: bool,
}

#[derive(Serialize, Type)]
pub struct AssetFile {
    name: String,
    file: String,
}

#[derive(Serialize, Type)]
pub struct Opened {
    document: Value,
    layers: Vec<LayerPixels>,
    assets: Vec<AssetFile>,
}

const MAX_ENTRIES: usize = 2048;
const MAX_ENTRY_BYTES: u64 = 64 * 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 256 * 1024 * 1024;

fn read_bounded(reader: impl Read, declared: u64, limit: u64) -> Result<Vec<u8>, String> {
    let mut data = Vec::with_capacity(declared.min(limit).min(1024 * 1024) as usize);
    reader
        .take(limit.saturating_add(1))
        .read_to_end(&mut data)
        .map_err(failed)?;
    if data.len() as u64 > limit {
        return Err(t!(L10N, "easel-error-not-document"));
    }
    Ok(data)
}

fn read_entry(
    archive: &mut ZipArchive<File>,
    index: usize,
    remaining: &mut u64,
) -> Result<(String, Vec<u8>), String> {
    let entry = archive.by_index(index).map_err(failed)?;
    let name = entry.name().map_err(failed)?.into_owned();
    let declared = entry.size();
    let limit = MAX_ENTRY_BYTES.min(*remaining);
    let data = read_bounded(entry, declared, limit)?;
    *remaining = remaining.saturating_sub(data.len() as u64);
    Ok((name, data))
}

fn archive(path: &Path) -> Result<ZipArchive<File>, String> {
    let mut archive = ZipArchive::new(File::open(path).map_err(failed)?).map_err(failed)?;
    if archive.is_empty() || archive.len() > MAX_ENTRIES {
        return Err(t!(L10N, "easel-error-not-document"));
    }
    let mut budget = MIME.len() as u64;
    let (_, mime) = read_entry(&mut archive, 0, &mut budget)?;
    if mime != MIME.as_bytes() {
        return Err(t!(L10N, "easel-error-not-document"));
    }
    Ok(archive)
}

fn grid_name(name: &str) -> Option<(&str, bool)> {
    let (folder, rest) = name.split_once('/')?;
    let layer = rest.strip_suffix(".tiles")?;
    match folder {
        "layers" => Some((layer, false)),
        "masks" => Some((layer, true)),
        _ => None,
    }
}

pub fn open(path: &Path) -> Result<Opened, String> {
    let mut archive = archive(path)?;
    let mut document = Value::Null;
    let mut layers = Vec::new();
    let mut assets = Vec::new();
    let mut remaining = MAX_TOTAL_BYTES;
    for index in 1..archive.len() {
        let (name, data) = read_entry(&mut archive, index, &mut remaining)?;
        if name == DOCUMENT {
            document = serde_json::from_slice(&data).map_err(failed)?;
        } else if let Some((layer, mask)) = grid_name(&name) {
            let (indices, pixels) =
                tiles::decode(&data, if mask { MASK_TILE_BYTES } else { TILE_BYTES })?;
            let file = cache_file("tiles")?;
            fs::write(&file, pixels).map_err(failed)?;
            layers.push(LayerPixels {
                layer: layer.to_string(),
                file: file.to_string_lossy().into_owned(),
                indices,
                mask,
            });
        } else if let Some(asset) = name.strip_prefix("assets/") {
            let file = cache_file(asset)?;
            fs::write(&file, data).map_err(failed)?;
            assets.push(AssetFile {
                name: asset.to_string(),
                file: file.to_string_lossy().into_owned(),
            });
        }
    }
    Ok(Opened {
        document,
        layers,
        assets,
    })
}

pub fn preview(path: &Path) -> Result<String, String> {
    let mut archive = archive(path)?;
    let entry = archive.by_name(PREVIEW).map_err(failed)?;
    let declared = entry.size();
    let data = read_bounded(entry, declared, MAX_ENTRY_BYTES)?;
    let file = cache_file("preview.png")?;
    fs::write(&file, data).map_err(failed)?;
    Ok(file.to_string_lossy().into_owned())
}
