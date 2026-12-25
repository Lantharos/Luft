mod blocks;
mod fonts;
mod words;

use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use krilla::Document;
use krilla::color::rgb;
use krilla::geom::{PathBuilder, Point, Size};
use krilla::page::PageSettings;
use krilla::paint::{Fill, Stroke};
use krilla::surface::Surface;

use self::blocks::{Block, Span};
use self::fonts::{Face, FontFiles, Fonts};
use self::words::{Word, words, wrap};
use crate::engine::error::{Failure, Result};

const PAGE: (f32, f32) = (595.28, 841.89);
const MARGIN: f32 = 56.0;
const BODY_SIZE: f32 = 11.0;
const CODE_SIZE: f32 = 9.5;
const LEADING: f32 = 1.45;
const BLOCK_GAP: f32 = 8.0;
const INDENT: f32 = 16.0;
const TAB: &str = "    ";
const UNKNOWN_SYMBOL: &str = "□";

enum Draw {
    Word { x: f32, y: f32, word: Word },
    Rule { y: f32 },
}

struct Pen {
    pages: Vec<Vec<Draw>>,
    y: f32,
}

impl Pen {
    fn room(&mut self, height: f32) {
        if self.y + height > PAGE.1 - MARGIN {
            self.pages.push(Vec::new());
            self.y = MARGIN;
        }
    }

    fn draw(&mut self, draw: Draw) {
        self.pages
            .last_mut()
            .expect("there is always a current page")
            .push(draw);
    }

    fn line(&mut self, mut x: f32, words: Vec<Word>) {
        for word in words {
            let width = word.width;
            self.draw(Draw::Word { x, y: self.y, word });
            x += width;
        }
    }
}

fn place(blocks: &[Block], fonts: &Fonts<'_>, pen: &mut Pen) {
    let full = PAGE.0 - MARGIN * 2.0;
    for block in blocks {
        match block {
            Block::Text {
                spans,
                size,
                indent,
                marker,
            } => {
                let line_height = size * LEADING;
                let lines = wrap(words(spans, fonts, *size), full - indent);
                for (index, line) in lines.into_iter().enumerate() {
                    pen.room(line_height);
                    pen.y += line_height;
                    if let (0, Some(marker)) = (index, marker) {
                        let marker = fonts.shape(Face::Regular as usize, *size, marker);
                        pen.line(MARGIN + indent - INDENT, vec![marker]);
                    }
                    pen.line(MARGIN + indent, line);
                }
                pen.y += BLOCK_GAP;
            }
            Block::Code(code) => {
                let line_height = CODE_SIZE * LEADING;
                let indent = INDENT / 2.0;
                for line in code.lines() {
                    let span = Span {
                        text: line.to_owned(),
                        face: Face::Mono,
                    };
                    for line in wrap(words(&[span], fonts, CODE_SIZE), full - indent) {
                        pen.room(line_height);
                        pen.y += line_height;
                        pen.line(MARGIN + indent, line);
                    }
                }
                pen.y += BLOCK_GAP;
            }
            Block::Rule => {
                pen.room(BLOCK_GAP * 2.0);
                pen.y += BLOCK_GAP;
                pen.draw(Draw::Rule { y: pen.y });
                pen.y += BLOCK_GAP;
            }
        }
    }
}

fn paint(surface: &mut Surface<'_>, fonts: &Fonts<'_>, draws: Vec<Draw>) {
    surface.set_fill(Some(Fill {
        paint: rgb::Color::black().into(),
        ..Fill::default()
    }));
    for draw in draws {
        match draw {
            Draw::Word { x, y, word } => surface.draw_glyphs(
                Point::from_xy(x, y),
                &word.glyphs,
                fonts.font(word.font),
                &word.text,
                word.size,
                false,
            ),
            Draw::Rule { y } => {
                let mut path = PathBuilder::new();
                path.move_to(MARGIN, y);
                path.line_to(PAGE.0 - MARGIN, y);
                if let Some(path) = path.finish() {
                    surface.set_stroke(Some(Stroke::default()));
                    surface.draw_path(&path);
                    surface.set_stroke(None);
                }
            }
        }
    }
}

fn letters(blocks: &mut [Block]) -> BTreeSet<(char, Face)> {
    blocks
        .iter_mut()
        .flat_map(Block::texts)
        .flat_map(|(text, face)| text.chars().map(move |letter| (letter, face)))
        .collect()
}

fn replace_unknown(blocks: &mut [Block], unknown: &BTreeSet<char>) {
    for (text, _) in blocks.iter_mut().flat_map(Block::texts) {
        if text.contains(|letter| letter == '\t' || unknown.contains(&letter)) {
            *text = text
                .replace('\t', TAB)
                .replace(|letter| unknown.contains(&letter), UNKNOWN_SYMBOL);
        }
    }
}

pub fn to_pdf(markdown: &str, out: &Path) -> Result<()> {
    let mut blocks = blocks::collect(markdown);
    let mut files = FontFiles::bundled()?;
    let unknown = files.cover(&letters(&mut blocks))?;
    replace_unknown(&mut blocks, &unknown);
    let fonts = Fonts::open(&files)?;
    let mut pen = Pen {
        pages: vec![Vec::new()],
        y: MARGIN,
    };
    place(&blocks, &fonts, &mut pen);
    let mut document = Document::new();
    for draws in pen.pages {
        let size = Size::from_wh(PAGE.0, PAGE.1).expect("the page size is valid");
        let mut page = document.start_page_with(PageSettings::new(size));
        let mut surface = page.surface();
        paint(&mut surface, &fonts, draws);
        surface.finish();
        page.finish();
    }
    let bytes = document
        .finish()
        .map_err(|error| Failure::damaged(format!("{error:?}")))?;
    fs::write(out, bytes)?;
    Ok(())
}
