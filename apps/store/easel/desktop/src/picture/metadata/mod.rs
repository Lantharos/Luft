pub mod avif;
mod tiff;
pub mod webp;
mod xmp;

use std::path::Path;

use glycin::{Loader, MainContextSelector};

use super::{context, loaders_sandbox, on_glycin};
use crate::files::failed;

/// What a picture says about itself, like when and where it was taken.
#[derive(Default)]
pub struct Details {
    pub exif: Option<Vec<u8>>,
    pub xmp: Option<String>,
}

impl Details {
    /// The details of the picture at `path`, for an edited version of it
    /// that's `width` by `height`.
    pub fn of(path: &Path, width: u32, height: u32) -> Result<Self, String> {
        let file = gio::File::for_path(path);
        let (exif, xmp) = on_glycin(move || async move {
            let mut loader = Loader::new(file);
            loader
                .main_context_selector(MainContextSelector::Specific(context()))
                .sandbox_selector(loaders_sandbox());
            let image = loader.load().await.map_err(failed)?;
            let details = image.details();
            Ok((
                details.metadata_exif().map(<[u8]>::to_vec),
                details.metadata_xmp().map(<[u8]>::to_vec),
            ))
        })?;
        Ok(Self {
            exif: exif.and_then(|exif| tiff::for_edited(exif, width, height)),
            xmp: xmp.and_then(xmp::for_edited),
        })
    }
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use super::super::encode::{Format, encode};
    use super::*;

    const AVIF: &[u8] = include_bytes!("plain.avif");
    const XMP: &str = "<x:xmpmeta xmlns:x=\"adobe:ns:meta/\"/>";

    fn details() -> Details {
        let mut exif = b"II\x2a\0\x08\0\0\0\x01\0".to_vec();
        exif.extend(b"\x0f\x01\x02\0\x04\0\0\0Leo\0\0\0\0\0");
        Details {
            exif: Some(exif),
            xmp: Some(XMP.into()),
        }
    }

    fn assert_described(picture: &[u8]) {
        let exif = exif::Reader::new()
            .read_from_container(&mut Cursor::new(picture))
            .unwrap();
        assert_eq!(Some(exif.buf()), details().exif.as_deref());
        assert!(
            picture
                .windows(XMP.len())
                .any(|part| part == XMP.as_bytes())
        );
    }

    #[test]
    fn every_format_keeps_a_photos_details() {
        for format in [Format::Png, Format::Jpeg, Format::Webp] {
            let picture = encode(format, 2, 2, vec![200; 16], 90, details()).unwrap();
            assert_described(&picture);
        }
        assert_described(&avif::describe(AVIF, &details()).unwrap());
    }
}
