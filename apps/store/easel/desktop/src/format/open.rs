use std::fs::File;
use std::io::{self, Read};
use std::path::{Path, PathBuf};

use luft_i18n::t;
use serde::Serialize;
use serde_json::Value;
use specta::Type;
use zip::read::ZipFile;
use zip::{CompressionMethod, ZipArchive};

use super::{DESCRIPTION_BYTES, DOCUMENT, MIME, PREVIEW, tile_bytes, tiles, tiles_in};
use crate::files::{cache_file, failed, release};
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

fn not_a_document() -> String {
    t!(L10N, "easel-error-not-document")
}

fn read_up_to(most: usize, mut entry: ZipFile<'_, File>) -> Result<Vec<u8>, String> {
    let mut data = Vec::new();
    (&mut entry)
        .take(most as u64 + 1)
        .read_to_end(&mut data)
        .map_err(failed)?;
    if data.len() > most {
        return Err(not_a_document());
    }
    Ok(data)
}

fn archive(path: &Path) -> Result<ZipArchive<File>, String> {
    let mut archive = ZipArchive::new(File::open(path).map_err(failed)?).map_err(failed)?;
    let first = archive.by_index(0).map_err(|_| not_a_document())?;
    if read_up_to(MIME.len(), first)? != MIME.as_bytes() {
        return Err(not_a_document());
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

/// Copies an entry that Easel keeps uncompressed, so it takes no more room
/// than the document does.
fn unpack(mut entry: ZipFile<'_, File>, to: &Path) -> Result<(), String> {
    if entry.compression() != CompressionMethod::Stored {
        return Err(not_a_document());
    }
    let mut target = File::create(to).map_err(failed)?;
    io::copy(&mut entry, &mut target).map_err(failed)?;
    Ok(())
}

impl Opened {
    /// Puts what's in `archive` in files for the page to read, which are named
    /// in `files` first.
    fn read(
        &mut self,
        archive: &mut ZipArchive<File>,
        files: &mut Vec<String>,
    ) -> Result<(), String> {
        let description = archive.by_name(DOCUMENT).map_err(|_| not_a_document())?;
        self.document =
            serde_json::from_slice(&read_up_to(DESCRIPTION_BYTES, description)?).map_err(failed)?;
        let tiles = tiles_in(&self.document).ok_or_else(not_a_document)?;
        let mut file = |name: &str| -> Result<(PathBuf, String), String> {
            let path = cache_file(name)?;
            let file = path.to_string_lossy().into_owned();
            files.push(file.clone());
            Ok((path, file))
        };
        for index in 1..archive.len() {
            let mut entry = archive.by_index(index).map_err(failed)?;
            let name = entry.name().map_err(failed)?.into_owned();
            if let Some((layer, mask)) = grid_name(&name) {
                let (path, file) = file("tiles")?;
                let mut target = File::create(path).map_err(failed)?;
                self.layers.push(LayerPixels {
                    layer: layer.to_string(),
                    file,
                    indices: tiles::decode(&mut entry, tiles, tile_bytes(mask), &mut target)?,
                    mask,
                });
            } else if let Some(asset) = name.strip_prefix("assets/") {
                let (path, file) = file(asset)?;
                unpack(entry, &path)?;
                self.assets.push(AssetFile {
                    name: asset.to_string(),
                    file,
                });
            }
        }
        Ok(())
    }
}

pub fn open(path: &Path) -> Result<Opened, String> {
    let mut opened = Opened {
        document: Value::Null,
        layers: Vec::new(),
        assets: Vec::new(),
    };
    let mut files = Vec::new();
    match opened.read(&mut archive(path)?, &mut files) {
        Ok(()) => Ok(opened),
        Err(error) => {
            release(&files)?;
            Err(error)
        }
    }
}

pub fn preview(path: &Path) -> Result<String, String> {
    let mut archive = archive(path)?;
    let file = cache_file("preview.png")?;
    unpack(archive.by_name(PREVIEW).map_err(failed)?, &file)?;
    Ok(file.to_string_lossy().into_owned())
}
