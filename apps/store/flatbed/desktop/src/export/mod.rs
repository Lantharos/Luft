mod pdf;
mod text;

use std::fs;
use std::path::{Path, PathBuf};

use image::codecs::png::PngEncoder;
use image::{ExtendedColorType, ImageEncoder};
use jpeg_encoder::{ColorType, Encoder};
use luft_app::portal::{FileChooser, Filter, uri_path};
use sabine::{BridgeEvent, SabineWindow};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::document::{self, Page};
use crate::imaging::{self, Cleaned, Mode};
use crate::settings::PaperSize;
use crate::{EVENTS, settings};

pub const PROGRESS: BridgeEvent<f32> = BridgeEvent::new("save.progress");

const JPEG_QUALITY: u8 = 92;

#[derive(Clone, Copy, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Format {
    Pdf,
    Jpeg,
    Png,
}

impl Format {
    fn extension(self) -> &'static str {
        match self {
            Self::Pdf => "pdf",
            Self::Jpeg => "jpg",
            Self::Png => "png",
        }
    }
}

#[derive(Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Save {
    pub format: Format,
    pub searchable: bool,
    pub name: String,
    pub title: String,
    pub filter: String,
    pub folder: Option<PathBuf>,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    pub path: String,
    pub files: Vec<String>,
}

pub async fn save(request: Save) -> Result<Option<Saved>, String> {
    let (pages, mode, _) = document::snapshot();
    if pages.is_empty() {
        return Ok(None);
    }
    let one_file = request.format == Format::Pdf || pages.len() == 1;
    let target = if one_file {
        choose_file(&request).await?
    } else {
        request.folder.clone()
    };
    let Some(target) = target else {
        return Ok(None);
    };
    let paper = settings::current().paper;
    tokio::task::spawn_blocking(move || match request.format {
        Format::Pdf => save_pdf(&target, &request.name, &pages, paper, request.searchable),
        format => save_pictures(&target, &request.name, &pages, mode, format),
    })
    .await
    .map_err(|error| error.to_string())?
    .map(Some)
}

async fn choose_file(request: &Save) -> Result<Option<PathBuf>, String> {
    let file_name = format!("{}.{}", request.name, request.format.extension());
    let documents = dirs::document_dir();
    let chosen = FileChooser {
        title: &request.title,
        filters: vec![Filter {
            name: &request.filter,
            patterns: vec![format!("*.{}", request.format.extension())],
        }],
        current_name: Some(&file_name),
        current_folder: documents.as_deref(),
        ..FileChooser::default()
    }
    .save()
    .await?;
    Ok(chosen.and_then(|uri| uri_path(&uri)))
}

fn progress(done: usize, total: usize) {
    EVENTS.emit(PROGRESS, done as f32 / total.max(1) as f32);
}

fn save_pdf(
    path: &Path,
    name: &str,
    pages: &[Page],
    paper: PaperSize,
    searchable: bool,
) -> Result<Saved, String> {
    let folder = document::folder();
    let sheets = pages
        .iter()
        .enumerate()
        .map(|(index, page)| {
            let image = page.image_path(&folder).ok_or("A page isn't ready yet")?;
            let words = if searchable {
                document::read_page(page)?
            } else {
                None
            };
            progress(index + 1, pages.len() + 1);
            Ok(pdf::Sheet {
                page,
                image: fs::read(image).map_err(|error| error.to_string())?,
                words,
            })
        })
        .collect::<Result<Vec<_>, String>>()?;
    pdf::write(path, name, &sheets, paper)?;
    progress(1, 1);
    let path = path.to_string_lossy().into_owned();
    Ok(Saved {
        files: vec![path.clone()],
        path,
    })
}

fn picture(cleaned: &Cleaned, format: Format) -> Result<Vec<u8>, String> {
    let (pixels, (width, height), colour) = match cleaned {
        Cleaned::Colour(image) => (image.as_raw(), image.dimensions(), ColorType::Rgb),
        Cleaned::Grey(image) | Cleaned::BlackAndWhite(image) => {
            (image.as_raw(), image.dimensions(), ColorType::Luma)
        }
    };
    let mut out = Vec::new();
    if format == Format::Jpeg {
        let size =
            |value: u32| u16::try_from(value).map_err(|_| "The page is too large".to_string());
        Encoder::new(&mut out, JPEG_QUALITY)
            .encode(pixels, size(width)?, size(height)?, colour)
            .map_err(|error| error.to_string())?;
    } else {
        let layout = if colour == ColorType::Rgb {
            ExtendedColorType::Rgb8
        } else {
            ExtendedColorType::L8
        };
        PngEncoder::new(&mut out)
            .write_image(pixels, width, height, layout)
            .map_err(|error| error.to_string())?;
    }
    Ok(out)
}

fn save_pictures(
    target: &Path,
    name: &str,
    pages: &[Page],
    mode: Mode,
    format: Format,
) -> Result<Saved, String> {
    let mut files = Vec::with_capacity(pages.len());
    for (index, page) in pages.iter().enumerate() {
        let source = document::source_of(page)?;
        let cleaned = imaging::develop(&source, &page.quad, page.turns, page.origin, mode);
        let path: PathBuf = if pages.len() == 1 {
            target.to_path_buf()
        } else {
            target.join(format!("{name} {}.{}", index + 1, format.extension()))
        };
        fs::write(&path, picture(&cleaned, format)?).map_err(|error| error.to_string())?;
        files.push(path.to_string_lossy().into_owned());
        progress(index + 1, pages.len());
    }
    Ok(Saved {
        path: target.to_string_lossy().into_owned(),
        files,
    })
}

pub fn declare(window: SabineWindow) -> SabineWindow {
    window.bridge_event(&PROGRESS)
}
