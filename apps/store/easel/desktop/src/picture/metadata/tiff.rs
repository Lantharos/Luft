const IMAGE_WIDTH: u32 = 0x0100;
const IMAGE_HEIGHT: u32 = 0x0101;
const ORIENTATION: u32 = 0x0112;
const THUMBNAIL_START: u32 = 0x0201;
const THUMBNAIL_LENGTH: u32 = 0x0202;
const EXIF_FOLDER: u32 = 0x8769;
const PIXEL_WIDTH: u32 = 0xa002;
const PIXEL_HEIGHT: u32 = 0xa003;

const FIRST_FOLDER: usize = 4;
const ENTRY: usize = 12;
const KIND: usize = 2;
const VALUE: usize = 8;
const SHORT: u32 = 3;
const UPRIGHT: u32 = 1;

struct Tiff {
    data: Vec<u8>,
    little_endian: bool,
}

impl Tiff {
    fn read(&self, at: usize, length: usize) -> Option<u32> {
        let bytes = self.data.get(at..at.checked_add(length)?)?;
        let add = |value: u32, byte: &u8| value << 8 | u32::from(*byte);
        Some(if self.little_endian {
            bytes.iter().rev().fold(0, add)
        } else {
            bytes.iter().fold(0, add)
        })
    }

    fn write(&mut self, at: usize, length: usize, value: u32) {
        let Some(target) = self.data.get_mut(at..at + length) else {
            return;
        };
        target.copy_from_slice(&value.to_be_bytes()[4 - length..]);
        if self.little_endian {
            target.reverse();
        }
    }

    /// Where the entries of `folder` end and the place of the next one is.
    fn end(&self, folder: usize) -> Option<usize> {
        Some(folder + 2 + self.read(folder, 2)? as usize * ENTRY)
    }

    /// Where the number `tag` has in `folder` is, and how long it is.
    fn find(&self, folder: usize, tag: u32) -> Option<(usize, usize)> {
        let entry = (folder + 2..self.end(folder)?)
            .step_by(ENTRY)
            .find(|&entry| self.read(entry, 2) == Some(tag))?;
        let short = self.read(entry + KIND, 2)? == SHORT;
        Some((entry + VALUE, if short { 2 } else { 4 }))
    }

    fn number(&self, folder: usize, tag: u32) -> Option<usize> {
        let (at, length) = self.find(folder, tag)?;
        Some(self.read(at, length)? as usize)
    }

    fn set(&mut self, folder: usize, tag: u32, value: u32) {
        if let Some((at, length)) = self.find(folder, tag) {
            self.write(at, length, value);
        }
    }

    /// Takes out the small picture of what the photo looked like before.
    fn drop_thumbnail(&mut self, first: usize) -> Option<()> {
        let next = self.end(first)?;
        let folder = self.read(next, 4)? as usize;
        self.write(next, 4, 0);
        let start = self.number(folder, THUMBNAIL_START)?;
        let length = self.number(folder, THUMBNAIL_LENGTH)?;
        self.data
            .get_mut(start..start.checked_add(length)?)?
            .fill(0);
        Some(())
    }
}

/// Changes only what no longer holds and leaves every other byte where it is,
/// since what cameras keep in there points to places in it.
pub fn for_edited(data: Vec<u8>, width: u32, height: u32) -> Option<Vec<u8>> {
    let mut tiff = Tiff {
        little_endian: data.starts_with(b"II"),
        data,
    };
    let first = tiff.read(FIRST_FOLDER, 4)? as usize;
    tiff.set(first, IMAGE_WIDTH, width);
    tiff.set(first, IMAGE_HEIGHT, height);
    tiff.set(first, ORIENTATION, UPRIGHT);
    if let Some(details) = tiff.number(first, EXIF_FOLDER) {
        tiff.set(details, PIXEL_WIDTH, width);
        tiff.set(details, PIXEL_HEIGHT, height);
    }
    tiff.drop_thumbnail(first);
    Some(tiff.data)
}

#[cfg(test)]
mod tests {
    use super::*;

    const THUMBNAIL: &[u8] = b"face";

    fn entry(tag: u32, kind: u16, value: u32) -> Vec<u8> {
        let mut entry = (tag as u16).to_be_bytes().to_vec();
        entry.extend(kind.to_be_bytes());
        entry.extend(1u32.to_be_bytes());
        match kind {
            3 => entry.extend([(value as u16).to_be_bytes(), [0; 2]].concat()),
            _ => entry.extend(value.to_be_bytes()),
        }
        entry
    }

    fn folder(entries: &[Vec<u8>], next: u32) -> Vec<u8> {
        let mut folder = (entries.len() as u16).to_be_bytes().to_vec();
        folder.extend(entries.concat());
        folder.extend(next.to_be_bytes());
        folder
    }

    fn photo(orientation: u32, width: u32, next: u32, thumbnail: &[u8]) -> Vec<u8> {
        let mut data = b"MM\0\x2a\0\0\0\x08".to_vec();
        data.extend(folder(
            &[
                entry(ORIENTATION, 3, orientation),
                entry(EXIF_FOLDER, 4, 38),
            ],
            next,
        ));
        data.extend(folder(&[entry(PIXEL_WIDTH, 4, width)], 0));
        data.extend(folder(
            &[
                entry(THUMBNAIL_START, 4, 86),
                entry(THUMBNAIL_LENGTH, 4, THUMBNAIL.len() as u32),
            ],
            0,
        ));
        data.extend(thumbnail);
        data
    }

    #[test]
    fn a_photo_keeps_its_details_but_not_its_old_look() {
        let edited = for_edited(photo(6, 4000, 56, THUMBNAIL), 1200, 900).unwrap();
        assert_eq!(edited, photo(1, 1200, 0, &[0; 4]));
    }
}
