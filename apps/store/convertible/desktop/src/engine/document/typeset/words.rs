use std::rc::Rc;

use krilla::text::{Glyph, KrillaGlyph};

use super::blocks::Span;
use super::fonts::Fonts;

pub struct Word {
    pub font: usize,
    pub size: f32,
    pub text: Rc<str>,
    pub glyphs: Vec<KrillaGlyph>,
    pub width: f32,
}

impl Word {
    pub fn new(font: usize, size: f32, text: Rc<str>, glyphs: Vec<KrillaGlyph>) -> Self {
        Self {
            width: glyphs.iter().map(|glyph| glyph.x_advance(size)).sum(),
            font,
            size,
            text,
            glyphs,
        }
    }

    fn is_space(&self, glyph: &KrillaGlyph) -> bool {
        &self.text[glyph.text_range()] == " "
    }

    fn visible_width(&self) -> f32 {
        let space = self.glyphs.last().filter(|glyph| self.is_space(glyph));
        self.width - space.map_or(0.0, |glyph| glyph.x_advance(self.size))
    }

    fn breaks_anywhere(&self) -> bool {
        self.text.chars().any(|letter| {
            matches!(letter, '\u{2E80}'..='\u{9FFF}' | '\u{F900}'..='\u{FAFF}' | '\u{20000}'..='\u{3FFFF}')
        })
    }

    fn broken(&self, first: f32, limit: f32) -> Vec<Self> {
        let mut pieces = Vec::new();
        let mut glyphs: Vec<KrillaGlyph> = Vec::new();
        let (mut used, mut room) = (0.0, first);
        for glyph in &self.glyphs {
            let advance = glyph.x_advance(self.size);
            let starts = glyphs
                .last()
                .is_none_or(|last| last.text_range() != glyph.text_range());
            let fits = used + advance <= room || self.is_space(glyph);
            if starts && !fits && (!glyphs.is_empty() || room < limit) {
                pieces.push(std::mem::take(&mut glyphs));
                (used, room) = (0.0, limit);
            }
            used += advance;
            glyphs.push(glyph.clone());
        }
        pieces.push(glyphs);
        pieces
            .into_iter()
            .map(|glyphs| Self::new(self.font, self.size, self.text.clone(), glyphs))
            .collect()
    }
}

pub fn words(spans: &[Span], fonts: &Fonts<'_>, size: f32) -> Vec<Word> {
    spans
        .iter()
        .flat_map(|span| fonts.runs(&span.text, span.face))
        .flat_map(|(font, run)| run.split_inclusive(' ').map(move |part| (font, part)))
        .map(|(font, part)| fonts.shape(font, size, part))
        .collect()
}

pub fn wrap(words: Vec<Word>, limit: f32) -> Vec<Vec<Word>> {
    let mut lines = Vec::new();
    let mut line = Vec::new();
    let mut used = 0.0;
    for word in words {
        let visible = word.visible_width();
        if used + visible <= limit {
            used += word.width;
            line.push(word);
            continue;
        }
        let mut room = limit - used;
        if !word.breaks_anywhere() && !line.is_empty() {
            lines.push(std::mem::take(&mut line));
            room = limit;
        }
        let mut pieces = word.broken(room, limit);
        let last = pieces.pop();
        for piece in pieces {
            line.push(piece);
            lines.push(std::mem::take(&mut line));
        }
        used = last.as_ref().map_or(0.0, |piece| piece.width);
        line.extend(last);
    }
    lines.push(line);
    lines
}
