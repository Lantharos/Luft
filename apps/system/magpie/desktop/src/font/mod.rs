mod data;
mod faces;
mod install;
mod preview;

use std::path::Path;

use serde::Serialize;

use data::FontData;
pub use faces::FontFace;
use specta::Type;

pub use install::{FontStatus, install, remove, status, use_as};
pub use luft_app::fonts::Role;
pub use preview::face;

#[derive(Serialize, Type)]
pub struct FontFile {
    format: String,
    faces: Vec<FontFace>,
}

pub fn info(path: &Path) -> Result<FontFile, String> {
    let data = FontData::read(path)?;
    Ok(FontFile {
        format: data.format(),
        faces: faces::read(&data.bytes)?,
    })
}
