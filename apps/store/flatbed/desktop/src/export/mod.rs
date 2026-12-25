mod pdf;
mod text;

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use image::codecs::png::PngEncoder;
use image::{ExtendedColorType, ImageEncoder};
use jpeg_encoder::{ColorType, Encoder};
use luft_app::portal::{FileChooser, Filter, uri_path};
use sabine::{AppEvent, SabineWindow};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::document::{self, Page};
use crate::imaging::{self, Cleaned, Mode};
use crate::settings::PaperSize;
use crate::{EVENTS, settings};

pub const PROGRESS: AppEvent<f32> = AppEvent::new("save.progress");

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
    let (asked, ..) = document::snapshot();
    if asked.is_empty() {
        return Ok(None);
    }
    let one_file = request.format == Format::Pdf || asked.len() == 1;
    let target = if one_file {
        choose_file(&request).await?
    } else {
        request.folder.clone()
    };
    let Some(target) = target else {
        return Ok(None);
    };
    let paper = settings::current().paper;
    tokio::task::spawn_blocking(move || {
        document::wait_until_developed();
        let (mut pages, mode, _) = document::snapshot();
        pages.retain(|page| asked.iter().any(|asked| asked.id == page.id));
        if pages.is_empty() {
            return Ok(None);
        }
        match request.format {
            Format::Pdf => save_pdf(&target, &request.name, &pages, paper, request.searchable),
            format => save_pictures(&target, &request.name, &pages, mode, format),
        }
        .map(Some)
    })
    .await
    .map_err(|error| error.to_string())?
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

fn free_names(folder: &Path, name: &str, count: usize, extension: &str) -> Vec<PathBuf> {
    let set = |stem: &str| -> Vec<PathBuf> {
        (1..=count)
            .map(|number| folder.join(format!("{stem} {number}.{extension}")))
            .collect()
    };
    let mut paths = set(name);
    let mut copy = 2;
    while paths.iter().any(|path| path.symlink_metadata().is_ok()) {
        paths = set(&format!("{name} ({copy})"));
        copy += 1;
    }
    paths
}

fn save_pictures(
    target: &Path,
    name: &str,
    pages: &[Page],
    mode: Mode,
    format: Format,
) -> Result<Saved, String> {
    let several = target.is_dir();
    let paths = if several {
        free_names(target, name, pages.len(), format.extension())
    } else {
        vec![target.to_path_buf()]
    };
    let mut created = Vec::with_capacity(paths.len());
    let result = pages.iter().zip(&paths).try_for_each(|(page, path)| {
        let source = document::source_of(page)?;
        let cleaned = imaging::develop(&source, &page.quad, page.turns, page.origin, mode);
        let bytes = picture(&cleaned, format)?;
        if several {
            create(path, &bytes, &mut created)
        } else {
            fs::write(path, bytes)
        }
        .map_err(|error| error.to_string())?;
        progress(created.len().max(1), pages.len());
        Ok(())
    });
    if result.is_err() {
        for path in created {
            let _ = fs::remove_file(path);
        }
    }
    result.map(|()| Saved {
        path: target.to_string_lossy().into_owned(),
        files: paths
            .iter()
            .map(|path| path.to_string_lossy().into_owned())
            .collect(),
    })
}

fn create<'a>(path: &'a Path, bytes: &[u8], created: &mut Vec<&'a Path>) -> io::Result<()> {
    let mut file = File::create_new(path)?;
    created.push(path);
    file.write_all(bytes)
}

pub fn declare(window: SabineWindow) -> SabineWindow {
    window.bridge_event(&PROGRESS)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_set_of_pictures_never_takes_the_name_of_an_earlier_one() {
        let folder = tempfile::tempdir().unwrap();
        fs::write(folder.path().join("Scan 2.jpg"), b"earlier").unwrap();
        let names = free_names(folder.path(), "Scan", 3, "jpg");
        assert_eq!(names[0], folder.path().join("Scan (2) 1.jpg"));
        assert_eq!(names[2], folder.path().join("Scan (2) 3.jpg"));
    }
}
