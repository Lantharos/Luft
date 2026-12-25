use std::cmp::Reverse;
use std::collections::BTreeSet;
use std::rc::Rc;
use std::sync::Arc;

use krilla::text::{Font, GlyphId, KrillaGlyph, Tag};
use resvg::usvg::fontdb::{Database, FaceInfo, Stretch, Style};
use rustybuzz::ttf_parser;
use rustybuzz::{Direction, UnicodeBuffer, Variation};

use super::words::Word;
use crate::engine::error::{Failure, Result};
use crate::l10n::L10N;
use luft_i18n::t;

const REGULAR: &[u8] =
    include_bytes!("../../../../../../../../packages/web/ui/fonts/OpenRunde-Regular.woff2");
const SEMIBOLD: &[u8] =
    include_bytes!("../../../../../../../../packages/web/ui/fonts/OpenRunde-Semibold.woff2");
const MONO: &[u8] =
    include_bytes!("../../../../../../../../packages/web/ui/fonts/MapleMono-NF-Regular.woff2");
const JOINER: char = '\u{200D}';
const WEIGHT_AXIS: &[u8; 4] = b"wght";
const NORMAL_WEIGHT: f32 = 400.0;

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Face {
    Regular,
    Bold,
    Mono,
}

pub struct FontFile {
    data: Arc<Vec<u8>>,
    index: u32,
}

fn bundled(woff2: &[u8]) -> Result<FontFile> {
    let data =
        wuff::decompress_woff2(woff2).map_err(|error| Failure::damaged(format!("{error:?}")))?;
    Ok(FontFile {
        data: Arc::new(data),
        index: 0,
    })
}

const fn invisible(letter: char) -> bool {
    matches!(
        letter,
        '\u{00AD}'
            | '\u{200B}'..='\u{200F}'
            | '\u{2060}'..='\u{2064}'
            | '\u{FE00}'..='\u{FE0F}'
            | '\u{FEFF}'
            | '\u{E0020}'..='\u{E007F}'
            | '\u{E0100}'..='\u{E01EF}'
    )
}

const fn right_to_left(letter: char) -> bool {
    matches!(
        letter,
        '\u{0590}'..='\u{08FF}'
            | '\u{FB1D}'..='\u{FDFF}'
            | '\u{FE70}'..='\u{FEFE}'
            | '\u{10800}'..='\u{10FFF}'
            | '\u{1E800}'..='\u{1EFFF}'
    )
}

fn suits(info: &FaceInfo) -> (bool, bool, Reverse<u16>) {
    let named = |part: &str| info.families.iter().any(|(name, _)| name.contains(part));
    (
        named("moji"),
        named("Sans"),
        Reverse(info.weight.0.abs_diff(NORMAL_WEIGHT as u16)),
    )
}

fn installed(missing: &mut BTreeSet<char>) -> Vec<FontFile> {
    let mut database = Database::new();
    database.load_system_fonts();
    let mut candidates: Vec<(&FaceInfo, Vec<char>)> = database
        .faces()
        .filter(|info| info.style == Style::Normal && info.stretch == Stretch::Normal)
        .filter_map(|info| {
            let covered = database.with_face_data(info.id, |data, index| {
                let face = ttf_parser::Face::parse(data, index).ok()?;
                Some(
                    missing
                        .iter()
                        .copied()
                        .filter(|letter| face.glyph_index(*letter).is_some())
                        .collect(),
                )
            })??;
            Some((info, covered))
        })
        .collect();
    let mut chosen = Vec::new();
    loop {
        candidates.retain_mut(|(_, covered)| {
            covered.retain(|letter| missing.contains(letter));
            !covered.is_empty()
        });
        let best = candidates
            .iter()
            .max_by_key(|(info, covered)| (covered.len(), suits(info)));
        let Some((info, covered)) = best else {
            return chosen;
        };
        chosen.extend(database.with_face_data(info.id, |data, index| FontFile {
            data: Arc::new(data.to_vec()),
            index,
        }));
        covered.iter().for_each(|letter| {
            missing.remove(letter);
        });
    }
}

pub struct FontFiles(Vec<FontFile>);

impl FontFiles {
    pub fn bundled() -> Result<Self> {
        Ok(Self(vec![
            bundled(REGULAR)?,
            bundled(SEMIBOLD)?,
            bundled(MONO)?,
        ]))
    }

    pub fn cover(&mut self, letters: &BTreeSet<(char, Face)>) -> Result<BTreeSet<char>> {
        let refused = |letter: &char| {
            Err(Failure::new(t!(
                L10N,
                "failure-pdf-letter",
                letter = letter.to_string()
            )))
        };
        let fonts = Fonts::open(self)?;
        let mut missing: BTreeSet<char> = letters
            .iter()
            .filter(|(letter, face)| {
                !letter.is_control() && !invisible(*letter) && fonts.pick(*letter, *face).is_none()
            })
            .map(|(letter, _)| *letter)
            .collect();
        if let Some(letter) = missing.iter().find(|letter| right_to_left(**letter)) {
            return refused(letter);
        }
        if missing.is_empty() {
            return Ok(missing);
        }
        self.0.extend(installed(&mut missing));
        match missing.iter().find(|letter| letter.is_alphanumeric()) {
            Some(letter) => refused(letter),
            None => Ok(missing),
        }
    }
}

struct Opened<'a> {
    shaper: rustybuzz::Face<'a>,
    font: Font,
}

fn open(file: &FontFile) -> Option<Opened<'_>> {
    let mut shaper = rustybuzz::Face::from_slice(&file.data, file.index)?;
    let weight = shaper
        .variation_axes()
        .into_iter()
        .find(|axis| axis.tag == ttf_parser::Tag::from_bytes(WEIGHT_AXIS))
        .map(|axis| NORMAL_WEIGHT.clamp(axis.min_value, axis.max_value));
    let mut position = Vec::new();
    if let Some(value) = weight {
        shaper.set_variations(&[Variation {
            tag: ttf_parser::Tag::from_bytes(WEIGHT_AXIS),
            value,
        }]);
        position.push((Tag::new(WEIGHT_AXIS), value));
    }
    let font = Font::new_variable(file.data.clone().into(), file.index, &position)?;
    Some(Opened { shaper, font })
}

pub struct Fonts<'a>(Vec<Opened<'a>>);

impl<'a> Fonts<'a> {
    pub fn open(files: &'a FontFiles) -> Result<Self> {
        let opened: Option<Vec<_>> = files.0.iter().map(open).collect();
        opened.map(Self).ok_or_else(|| Failure::damaged("font"))
    }

    pub fn font(&self, index: usize) -> Font {
        self.0[index].font.clone()
    }

    fn has(&self, index: usize, letter: char) -> bool {
        self.0[index].shaper.glyph_index(letter).is_some()
    }

    fn pick(&self, letter: char, face: Face) -> Option<usize> {
        let symbols = (!letter.is_alphanumeric()).then_some(Face::Mono as usize);
        [face as usize, Face::Regular as usize]
            .into_iter()
            .chain(symbols)
            .chain(Face::Mono as usize + 1..self.0.len())
            .find(|index| self.has(*index, letter))
    }

    pub fn runs<'t>(&self, text: &'t str, face: Face) -> Vec<(usize, &'t str)> {
        let mut starts: Vec<(usize, usize)> = Vec::new();
        let mut joined = false;
        for (at, letter) in text.char_indices() {
            let current = starts.last().map(|(font, _)| *font);
            let stays = invisible(letter)
                || (joined && current.is_some_and(|current| self.has(current, letter)));
            let font = match current {
                Some(current) if stays => current,
                _ => self.pick(letter, face).unwrap_or(face as usize),
            };
            if current != Some(font) {
                starts.push((font, at));
            }
            joined = letter == JOINER;
        }
        let ends = starts.iter().skip(1).map(|(_, at)| *at);
        let ends: Vec<usize> = ends.chain([text.len()]).collect();
        starts
            .into_iter()
            .zip(ends)
            .map(|((font, start), end)| (font, &text[start..end]))
            .collect()
    }

    pub fn shape(&self, font: usize, size: f32, text: &str) -> Word {
        let shaper = &self.0[font].shaper;
        let mut buffer = UnicodeBuffer::new();
        buffer.push_str(text);
        buffer.guess_segment_properties();
        buffer.set_direction(Direction::LeftToRight);
        let shaped = rustybuzz::shape(shaper, &[], buffer);
        let em = shaper.units_per_em() as f32;
        let (mut end, mut next) = (text.len(), text.len());
        let mut glyphs: Vec<KrillaGlyph> = shaped
            .glyph_infos()
            .iter()
            .zip(shaped.glyph_positions())
            .rev()
            .map(|(info, position)| {
                let start = info.cluster as usize;
                if start != next {
                    (end, next) = (next, start);
                }
                KrillaGlyph::new(
                    GlyphId::new(info.glyph_id),
                    position.x_advance as f32 / em,
                    position.x_offset as f32 / em,
                    position.y_offset as f32 / em,
                    position.y_advance as f32 / em,
                    start..end,
                    None,
                )
            })
            .collect();
        glyphs.reverse();
        Word::new(font, size, Rc::from(text), glyphs)
    }
}
