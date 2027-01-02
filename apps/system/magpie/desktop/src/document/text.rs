use hayro::hayro_interpret::font::{Glyph, GlyphRun};
use hayro::hayro_interpret::hayro_cmap::BfString;
use hayro::hayro_interpret::util::TransformExt;
use hayro::hayro_interpret::{
    BlendMode, ClipPath, Context, Device, DrawMode, DrawProps, Image, ImageDrawProps,
    InterpreterCache, InterpreterSettings, SoftMask, interpret_page,
};
use hayro::hayro_syntax::page::Page;
use hayro::kurbo::{Affine, BezPath, Point, Rect, Vec2};
use serde::Serialize;
use specta::Type;
use unicode_normalization::UnicodeNormalization;

/// How many units of a font make up its size.
const EM: f64 = 1000.0;
/// How far letters reach above and below the line they stand on.
const ABOVE: f64 = 820.0;
const BELOW: f64 = 220.0;
/// How far apart letters are for a space between them, and for a line of its own, for their size.
const SPACE: f64 = 0.17;
const APART: f64 = 1.6;
/// How far a letter is off its line at most.
const RAISED: f64 = 0.5;
/// How close the same letter is to be the same one, drawn twice to look bold.
const TWICE: f64 = 0.1;

/// Letters that follow each other, and where each of them is.
#[derive(Default, Serialize, Type)]
pub struct Line {
    pub text: String,
    /// The left, top, right and bottom of every letter.
    pub boxes: Vec<[f32; 4]>,
}

/// Where something that was searched for is, which is more than one place when it runs over lines.
#[derive(Serialize, Type)]
pub struct Match(Vec<[f32; 4]>);

struct Pen {
    letters: String,
    from: Point,
    to: Point,
    size: f64,
}

#[derive(Default)]
struct Reader {
    lines: Vec<Line>,
    pen: Option<Pen>,
}

impl Reader {
    fn letters(&mut self, letters: String, at: Affine, advance: f64) {
        let (from, to) = (at * Point::ORIGIN, at * Point::new(advance, 0.0));
        let size = (at * Point::new(0.0, EM)).distance(from);
        if size < 0.1 || letters.is_empty() {
            return;
        }
        let along = match (to - from).hypot() {
            0.0 => Vec2::new(1.0, 0.0),
            length => (to - from) / length,
        };
        let follows = self.pen.as_ref().and_then(|pen| {
            let gap = from - pen.to;
            let (ahead, aside) = (gap.dot(along), gap.cross(along).abs());
            (aside < RAISED * pen.size && ahead > -RAISED * size && ahead < APART * size)
                .then_some(ahead)
        });
        if let Some(pen) = &self.pen
            && pen.from.distance(from) < TWICE * size
            && pen.letters == letters
        {
            return;
        }
        let area = at.transform_rect_bbox(Rect::new(0.0, -BELOW, advance, ABOVE));
        if follows.is_none() {
            self.lines.push(Line::default());
        }
        let line = self.lines.last_mut().expect("a line was started");
        if follows.is_some_and(|ahead| ahead > SPACE * size)
            && !line.text.ends_with(' ')
            && letters != " "
        {
            let before = line.boxes.last().copied().unwrap_or_default();
            line.text.push(' ');
            line.boxes
                .push([before[2], before[1], area.x0 as f32, before[3]]);
        }
        let count = letters.chars().count() as f64;
        for (index, letter) in letters.chars().enumerate() {
            let share = |part: f64| (area.x0 + area.width() * part / count) as f32;
            let index = index as f64;
            line.text.push(letter);
            line.boxes.push([
                share(index),
                area.y0 as f32,
                share(index + 1.0),
                area.y1 as f32,
            ]);
        }
        self.pen = Some(Pen {
            letters,
            from,
            to,
            size,
        });
    }
}

fn letters(glyph: &Glyph<'_>) -> String {
    let text = match glyph.as_unicode() {
        Some(BfString::Char(letter)) => letter.to_string(),
        Some(BfString::String(letters)) => letters,
        None => return String::new(),
    };
    let plain = |letter: char| match letter.is_whitespace() || letter.is_control() {
        true => ' ',
        false => letter,
    };
    text.chars().map(plain).collect()
}

impl<'a> Device<'a> for Reader {
    fn draw_glyph_run(&mut self, run: &GlyphRun<'_, 'a>, props: DrawProps<'a>, _: &DrawMode) {
        for glyph in run.glyphs() {
            let advance = match &**glyph {
                Glyph::Outline(glyph) => glyph.advance_width(),
                Glyph::Type3(glyph) => glyph.advance_width(),
            };
            let at = props.transform * glyph.transform();
            self.letters(letters(glyph), at, advance.unwrap_or(500.0).into());
        }
    }

    fn draw_path(&mut self, _: &BezPath, _: DrawProps<'a>, _: &DrawMode) {}
    fn draw_rect(&mut self, _: &Rect, _: DrawProps<'a>, _: &DrawMode) {}
    fn draw_image(&mut self, _: Image<'a, '_>, _: ImageDrawProps<'a>) {}
    fn push_clip_path(&mut self, _: &ClipPath) {}
    fn push_clip_rect(&mut self, _: &Rect) {}
    fn pop_clip(&mut self) {}
    fn push_transparency_group(
        &mut self,
        _: f32,
        _: Option<SoftMask<'a>>,
        _: BlendMode,
        _: bool,
        _: bool,
    ) {
    }
    fn pop_transparency_group(&mut self) {}
}

/// Turns a page the way it is seen, from its top left corner.
pub fn upright(page: &Page<'_>) -> Affine {
    page.initial_transform(true).to_kurbo()
}

pub fn read<'a>(page: &'a Page<'a>, cache: &InterpreterCache<'a>) -> Vec<Line> {
    let (width, height) = page.render_dimensions();
    let mut context = Context::new(
        upright(page),
        Rect::new(0.0, 0.0, width.into(), height.into()),
        cache,
        page.xref(),
        InterpreterSettings::default(),
    );
    let mut reader = Reader::default();
    interpret_page(page, &mut context, &mut reader);
    reader.lines
}

/// A letter without its accents, and small.
fn plain(letter: char) -> char {
    let letter = letter.nfd().next().unwrap_or(letter);
    letter.to_lowercase().next().unwrap_or(letter)
}

/// Words as they are compared, with one space between them.
pub fn folded(words: &str) -> Vec<char> {
    let words: Vec<&str> = words.split_whitespace().collect();
    words.join(" ").chars().map(plain).collect()
}

/// Every place on a page where these words are.
pub fn find(lines: &[Line], words: &[char]) -> Vec<Match> {
    let mut all: Vec<(char, usize, [f32; 4])> = Vec::new();
    for (index, line) in lines.iter().enumerate() {
        for (letter, &area) in line.text.chars().zip(&line.boxes) {
            if letter != ' ' || all.last().is_some_and(|(before, ..)| *before != ' ') {
                all.push((plain(letter), index, area));
            }
        }
        if let Some(&(before, _, area)) = all.last()
            && before != ' '
        {
            all.push((' ', index, [area[2], area[1], area[2], area[3]]));
        }
    }
    let mut matches = Vec::new();
    let mut from = 0;
    while !words.is_empty() && from + words.len() <= all.len() {
        let here = &all[from..from + words.len()];
        if here.iter().map(|(letter, ..)| letter).eq(words) {
            matches.push(Match(areas(here)));
            from += words.len();
        } else {
            from += 1;
        }
    }
    matches
}

/// One area for each line.
fn areas(letters: &[(char, usize, [f32; 4])]) -> Vec<[f32; 4]> {
    letters
        .chunk_by(|(_, a, _), (_, b, _)| a == b)
        .map(|line| {
            line.iter().map(|(.., area)| *area).fold(
                [f32::MAX, f32::MAX, f32::MIN, f32::MIN],
                |all, area| {
                    [
                        all[0].min(area[0]),
                        all[1].min(area[1]),
                        all[2].max(area[2]),
                        all[3].max(area[3]),
                    ]
                },
            )
        })
        .collect()
}
