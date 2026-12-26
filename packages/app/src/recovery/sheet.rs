use std::fs;
use std::sync::Arc;

use krilla::Document;
use krilla::geom::Point;
use krilla::page::PageSettings;
use krilla::text::{Font as Embedded, TextDirection};
use skrifa::instance::{LocationRef, Size};
use skrifa::{FontRef, MetadataProvider};

const PAGE: (f32, f32) = (595.0, 842.0);
const MARGIN: f32 = 56.0;
const LINE: f32 = 1.5;

#[derive(Clone, Copy)]
pub enum Font {
    Text,
    Heading,
    Key,
}

impl Font {
    const fn file(self) -> &'static str {
        match self {
            Font::Text => "/usr/share/fonts/luft/OpenRunde-Regular.otf",
            Font::Heading => "/usr/share/fonts/luft/OpenRunde-Bold.otf",
            Font::Key => "/usr/share/fonts/luft/MapleMono-NF-Bold.ttf",
        }
    }
}

struct Loaded {
    bytes: Arc<Vec<u8>>,
    embedded: Embedded,
}

fn load(font: Font) -> Result<Loaded, String> {
    let file = font.file();
    let bytes = Arc::new(fs::read(file).map_err(|error| format!("{file}: {error}"))?);
    Ok(Loaded {
        embedded: Embedded::new(bytes.clone().into(), 0)
            .ok_or_else(|| format!("{file} can't be embedded"))?,
        bytes,
    })
}

/// Text on its own lines, `gap` below what's above it.
pub struct Block {
    pub font: Font,
    pub size: f32,
    pub gap: f32,
    pub text: String,
}

/// Breaks `text` between words, so no line is wider than the page's text.
fn wrapped(text: &str, font: &FontRef, size: f32) -> Vec<String> {
    let characters = font.charmap();
    let metrics = font.glyph_metrics(Size::new(size), LocationRef::default());
    let width = |text: &str| -> f32 {
        text.chars()
            .filter_map(|character| metrics.advance_width(characters.map(character)?))
            .sum()
    };
    let mut lines: Vec<String> = Vec::new();
    for word in text.split_whitespace() {
        match lines.last_mut() {
            Some(line) if width(line) + width(" ") + width(word) <= PAGE.0 - 2.0 * MARGIN => {
                line.push(' ');
                line.push_str(word);
            }
            _ => lines.push(word.to_owned()),
        }
    }
    lines
}

pub fn pdf(blocks: &[Block]) -> Result<Vec<u8>, String> {
    let fonts = [load(Font::Text)?, load(Font::Heading)?, load(Font::Key)?];
    let settings = PageSettings::from_wh(PAGE.0, PAGE.1).ok_or("the page has no size")?;
    let mut document = Document::new();
    let mut page = document.start_page_with(settings);
    let mut surface = page.surface();
    let mut y = MARGIN;
    for block in blocks {
        let font = &fonts[block.font as usize];
        let measured = FontRef::new(&font.bytes).map_err(|error| error.to_string())?;
        let lines = match block.font {
            Font::Key => vec![block.text.clone()],
            Font::Text | Font::Heading => wrapped(&block.text, &measured, block.size),
        };
        for (index, line) in lines.iter().enumerate() {
            y += if index == 0 {
                block.gap
            } else {
                block.size * LINE
            };
            surface.draw_text(
                Point::from_xy(MARGIN, y),
                font.embedded.clone(),
                block.size,
                line,
                false,
                TextDirection::Auto,
            );
        }
    }
    surface.finish();
    page.finish();
    document.finish().map_err(|error| format!("{error:?}"))
}
