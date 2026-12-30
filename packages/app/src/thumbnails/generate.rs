use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};

use serde::Serialize;
use specta::Type;

use super::cache::{self, Source, ThumbnailSize};
use super::child::Cancellation;
use super::embedded;
use super::photoshop;
use super::raster;
use super::system::{Failure, Registry};
use super::{Renderer, album};

const SNIFF_BYTES: usize = 4096;

#[derive(Serialize, Type)]
pub(super) struct Ready {
    path: String,
    thumbnail: Option<String>,
    modified: i64,
}

pub(super) fn thumbnail(
    path: &Path,
    size: ThumbnailSize,
    registry: &Registry,
    cancellation: &Cancellation,
    renderer: Option<&Renderer>,
) -> Option<Ready> {
    if renderer.is_some_and(|renderer| !(renderer.allows)(path)) {
        return None;
    }
    let source = Source::new(path.to_path_buf())?;
    if source.is_cache_file() {
        return None;
    }
    let ready = |thumbnail: Option<PathBuf>| Ready {
        path: path.to_string_lossy().into_owned(),
        thumbnail: thumbnail.map(|path| path.to_string_lossy().into_owned()),
        modified: source.mtime,
    };
    if let Some(existing) = cache::lookup(&source, size) {
        return Some(ready(Some(existing)));
    }
    if cache::has_failed(&source, renderer.is_some()) {
        return Some(ready(None));
    }
    let mime = content_type(&source.path);
    let generated = if let Some(image) = decode(&source.path, &mime, source.bytes, size.pixels()) {
        image.or_else(|error| {
            if embedded::pictures(&mime, path).is_some()
                && let Some(renderer) = renderer
                && let Some(image) = (renderer.render)(path, &mime, size.pixels())
            {
                return Ok(image);
            }
            Err(error)
        })
    } else if let Some(image) =
        renderer.and_then(|f| (f.render)(&source.path, &mime, size.pixels()))
    {
        Ok(image)
    } else {
        let thumbnailed = match registry.find(&mime) {
            Some(thumbnailer) => match thumbnailer.run(&source, size, cancellation) {
                Ok(image) => raster::fit(image, size.pixels()),
                Err(Failure::Cancelled) => return None,
                Err(Failure::Failed(error)) => Err(error),
            },
            None if !album::is_music(&mime) => {
                return mime.starts_with("image/").then(|| ready(None));
            }
            None => Err("No thumbnailer reads this music".to_string()),
        };
        thumbnailed.or_else(|error| match album::folder_cover(&mime, &source.path) {
            Some(cover) => raster::render(&cover, size.pixels()),
            None => Err(error),
        })
    };
    match generated.and_then(|image| cache::store(&source, size, &image)) {
        Ok(path) => Some(ready(Some(path))),
        Err(_) => {
            cache::mark_failed(&source, renderer.is_some());
            Some(ready(None))
        }
    }
}

fn content_type(path: &Path) -> String {
    let (guess, uncertain) = gio::content_type_guess(Some(path), None);
    if !uncertain {
        return guess.to_string();
    }
    let mut data = Vec::with_capacity(SNIFF_BYTES);
    let _ = File::open(path).and_then(|file| file.take(SNIFF_BYTES as u64).read_to_end(&mut data));
    gio::content_type_guess(Some(path), Some(data.as_slice()))
        .0
        .to_string()
}

pub fn preview(path: &Path, pixels: u32) -> Option<Result<image::RgbaImage, String>> {
    decode(
        path,
        &content_type(path),
        path.metadata().ok()?.len(),
        pixels,
    )
}

fn decode(
    path: &Path,
    mime: &str,
    bytes: u64,
    pixels: u32,
) -> Option<Result<image::RgbaImage, String>> {
    if raster::decodes(mime, bytes) {
        Some(raster::render(path, pixels))
    } else if let Some(names) = embedded::pictures(mime, path) {
        Some(embedded::render(path, names, pixels))
    } else if photoshop::is_photoshop(mime, path) {
        Some(photoshop::render(path, pixels))
    } else {
        None
    }
}
