//! Turning the bytes of a file into text and back.

use chardetng::{EncodingDetector, Iso2022JpDetection, Utf8Detection};
use encoding_rs::{Encoding, UTF_8, UTF_16BE, UTF_16LE};
use luft_i18n::t;

use super::super::words::WORDS;

/// Text has no zeros among its first bytes.
const LOOKED_AT: usize = 8000;
/// How much of a file an encoding is guessed from.
const SAMPLE: usize = 1 << 20;

/// What a file is written in.
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Format {
    encoding: &'static Encoding,
    /// Whether it starts with a mark that says so.
    marked: bool,
}

pub const USUAL: Format = Format {
    encoding: UTF_8,
    marked: false,
};

/// What the name of UTF-8 with a mark ends in.
const WITH_MARK: &str = "-bom";

impl Format {
    pub fn named(name: &str) -> Option<Self> {
        let (label, marked) = match name.strip_suffix(WITH_MARK) {
            Some(label) => (label, true),
            None => (name, false),
        };
        let encoding = Encoding::for_label(label.as_bytes())?;
        Some(Self {
            encoding,
            marked: marked || encoding == UTF_16LE || encoding == UTF_16BE,
        })
    }

    pub fn name(&self) -> String {
        let mark = if self.marked && self.encoding == UTF_8 {
            WITH_MARK
        } else {
            ""
        };
        self.encoding.name().to_lowercase() + mark
    }
}

/// Reads bytes in the encoding they seem to be in, or in the one that is asked for.
pub fn decode(bytes: &[u8], wanted: Option<Format>) -> Result<(String, Format), String> {
    let marked = Encoding::for_bom(bytes);
    let encoding = wanted
        .map(|format| format.encoding)
        .or(marked.map(|(encoding, _)| encoding));
    let wide = encoding.is_some_and(|encoding| encoding == UTF_16LE || encoding == UTF_16BE);
    if !wide && bytes[..bytes.len().min(LOOKED_AT)].contains(&0) {
        return Err(t!(WORDS, "draft-error-not-text"));
    }
    let mark = marked
        .filter(|(known, _)| encoding == Some(known))
        .map_or(0, |(_, length)| length);
    let text = &bytes[mark..];
    let format = |encoding| Format {
        encoding,
        marked: mark > 0,
    };
    if let Some(encoding) = encoding {
        let (text, _) = encoding.decode_without_bom_handling(text);
        return Ok((text.into_owned(), format(encoding)));
    }
    if let Ok(text) = std::str::from_utf8(text) {
        return Ok((text.to_owned(), USUAL));
    }
    let encoding = guess(text);
    let (text, _) = encoding.decode_without_bom_handling(text);
    Ok((text.into_owned(), format(encoding)))
}

/// The start of a file as text, or nothing when it isn’t any.
pub fn glance(bytes: &[u8]) -> Option<String> {
    let whole = match std::str::from_utf8(bytes) {
        Err(error) if error.error_len().is_none() => error.valid_up_to(),
        _ => bytes.len(),
    };
    decode(&bytes[..whole], None).ok().map(|(text, _)| text)
}

fn guess(bytes: &[u8]) -> &'static Encoding {
    let mut detector = EncodingDetector::new(Iso2022JpDetection::Deny);
    detector.feed(&bytes[..bytes.len().min(SAMPLE)], true);
    detector.guess(None, Utf8Detection::Deny)
}

pub fn encode(text: &str, format: Format) -> Result<Vec<u8>, String> {
    let Format { encoding, marked } = format;
    if encoding == UTF_16LE {
        return Ok(wide(text, marked, u16::to_le_bytes));
    }
    if encoding == UTF_16BE {
        return Ok(wide(text, marked, u16::to_be_bytes));
    }
    if encoding == UTF_8 {
        let mark: &[u8] = if marked { b"\xEF\xBB\xBF" } else { &[] };
        return Ok([mark, text.as_bytes()].concat());
    }
    let (bytes, _, lost) = encoding.encode(text);
    if lost {
        return Err(t!(
            WORDS,
            "draft-error-unmappable",
            encoding = encoding.name()
        ));
    }
    Ok(bytes.into_owned())
}

fn wide(text: &str, marked: bool, bytes: fn(u16) -> [u8; 2]) -> Vec<u8> {
    let mark = marked.then_some(0xFEFF);
    mark.into_iter()
        .chain(text.encode_utf16())
        .flat_map(bytes)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn there_and_back(text: &str, name: &str) {
        let format = Format::named(name).unwrap();
        let bytes = encode(text, format).unwrap();
        assert!(
            decode(&bytes, Some(format)) == Ok((text.to_owned(), format)),
            "{name}"
        );
    }

    #[test]
    fn text_survives_every_way_of_writing_it() {
        for name in ["utf-8", "utf-8-bom", "utf-16le", "utf-16be"] {
            there_and_back("Dhërmi — 海", name);
        }
        there_and_back("Dhërmi", "windows-1252");
        there_and_back("Київ", "windows-1251");
        there_and_back("東京", "shift_jis");
    }

    #[test]
    fn a_mark_says_what_a_file_is_written_in() {
        for name in ["utf-8-bom", "utf-16le", "utf-16be"] {
            let bytes = encode("Vlorë", Format::named(name).unwrap()).unwrap();
            let (text, format) = decode(&bytes, None).unwrap();
            assert_eq!((text.as_str(), format.name().as_str()), ("Vlorë", name));
        }
    }

    #[test]
    fn what_has_no_mark_is_guessed() {
        let text = "Съешь же ещё этих мягких французских булок, да выпей чаю";
        let bytes = encode(text, Format::named("windows-1251").unwrap()).unwrap();
        let (read, format) = decode(&bytes, None).unwrap();
        assert_eq!(
            (read.as_str(), format.name().as_str()),
            (text, "windows-1251")
        );
    }

    #[test]
    fn characters_an_encoding_lacks_are_not_lost_quietly() {
        assert!(encode("海", Format::named("windows-1252").unwrap()).is_err());
    }

    #[test]
    fn a_program_is_not_text() {
        assert!(decode(b"\x7fELF\x02\x01\x01\x00\x00", None).is_err());
    }

    #[test]
    fn a_glance_may_end_inside_a_character() {
        assert_eq!(glance(&"Vlorë".as_bytes()[..5]).as_deref(), Some("Vlor"));
    }
}
