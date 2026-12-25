use std::fs;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use gio::prelude::*;
use image::imageops::FilterType;
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader};
use luft_app::portal::{self, Filter};
use luft_i18n::t;

use crate::L10N;

const EXTENSIONS: [&str; 4] = ["jpg", "jpeg", "png", "webp"];
const SIZE: u32 = 512;

fn failed(error: impl std::fmt::Display) -> String {
    error.to_string()
}

pub async fn choose() -> Result<Option<PathBuf>, String> {
    let title = t!(L10N, "desktop-picture-choose-title");
    let filter = t!(L10N, "desktop-picture-filter");
    let Some(uri) = portal::open_file(
        &title,
        Filter {
            name: &filter,
            patterns: EXTENSIONS
                .iter()
                .map(|extension| format!("*.{extension}"))
                .collect(),
        },
    )
    .await?
    else {
        return Ok(None);
    };
    let source = gio::File::for_uri(&uri)
        .path()
        .ok_or_else(|| t!(L10N, "desktop-picture-unopenable"))?;
    tokio::task::spawn_blocking(move || square(&source))
        .await
        .map_err(failed)?
        .map(Some)
}

fn decode(source: &Path) -> Result<DynamicImage, String> {
    let mut decoder = ImageReader::open(source)
        .map_err(failed)?
        .with_guessed_format()
        .map_err(failed)?
        .into_decoder()
        .map_err(failed)?;
    let orientation = decoder.orientation().map_err(failed)?;
    let mut image = DynamicImage::from_decoder(decoder).map_err(failed)?;
    image.apply_orientation(orientation);
    Ok(image)
}

fn square(source: &Path) -> Result<PathBuf, String> {
    let metadata = fs::metadata(source).map_err(failed)?;
    let mut hasher = DefaultHasher::new();
    source.hash(&mut hasher);
    metadata.len().hash(&mut hasher);
    metadata
        .modified()
        .ok()
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map(|modified| modified.as_secs())
        .hash(&mut hasher);
    let cache = dirs::cache_dir()
        .ok_or_else(|| t!(L10N, "desktop-no-cache-folder"))?
        .join("com.lantharos.settings")
        .join("pictures");
    let target = cache.join(format!("{:016x}.png", hasher.finish()));
    if !target.exists() {
        let picture = decode(source)?.resize_to_fill(SIZE, SIZE, FilterType::Lanczos3);
        let mut png = Cursor::new(Vec::new());
        picture
            .write_to(&mut png, ImageFormat::Png)
            .map_err(failed)?;
        luft_app::files::replace(&target, png.get_ref()).map_err(failed)?;
    }
    Ok(target)
}
