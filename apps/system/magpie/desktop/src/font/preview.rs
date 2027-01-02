use std::path::Path;

use luft_i18n::t;
use skrifa::FontRef;
use write_fonts::FontBuilder;

use super::data::FontData;
use crate::l10n::L10N;

/// One face as a font of its own, unpacked from a collection or a web font.
pub fn face(path: &Path, index: u32) -> Result<Vec<u8>, String> {
    let data = FontData::read(path)?;
    if !data.is_collection() {
        return Ok(data.bytes);
    }
    let font =
        FontRef::from_index(&data.bytes, index).map_err(|_| t!(L10N, "magpie-font-damaged"))?;
    Ok(FontBuilder::new().copy_missing_tables(font).build())
}
