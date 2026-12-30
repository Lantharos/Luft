use std::fs::File;
use std::io::Read;
use std::path::Path;

use image::{ImageReader, Limits, RgbaImage};

use super::raster;

const MAX_PREVIEW_BYTES: u64 = 32 << 20;

pub(super) fn pictures(mime: &str, path: &Path) -> Option<&'static [&'static str]> {
    let suffix = path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    match suffix.as_str() {
        "easel" => Some(&["preview.png"]),
        "kra" | "ora" => Some(&["mergedimage.png", "preview.png", "Thumbnails/thumbnail.png"]),
        "odt" | "ods" | "odp" | "odg" => Some(&["Thumbnails/thumbnail.png"]),
        "docx" | "xlsx" | "pptx" => Some(&["docProps/thumbnail.jpeg", "docProps/thumbnail.png"]),
        "pages" | "key" | "numbers" => Some(&["preview.jpg", "QuickLook/Thumbnail.jpg"]),
        _ if mime == "application/vnd.lantharos.easel" => Some(&["preview.png"]),
        _ => None,
    }
}

pub(super) fn render(path: &Path, names: &[&str], max: u32) -> Result<RgbaImage, String> {
    let file = File::open(path).map_err(|error| error.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|error| error.to_string())?;
    let name = names
        .iter()
        .find(|name| archive.index_for_name(name).is_some())
        .ok_or("No preview")?;
    let entry = archive.by_name(name).map_err(|error| error.to_string())?;
    if entry.size() > MAX_PREVIEW_BYTES {
        return Err("The preview is too large".to_string());
    }
    let mut data = Vec::with_capacity(entry.size() as usize);
    entry
        .take(MAX_PREVIEW_BYTES)
        .read_to_end(&mut data)
        .map_err(|error| error.to_string())?;
    let mut reader = ImageReader::new(std::io::Cursor::new(data))
        .with_guessed_format()
        .map_err(|error| error.to_string())?;
    reader.limits(Limits::default());
    let image = reader.decode().map_err(|error| error.to_string())?;
    raster::fit(image, max)
}
