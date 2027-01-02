//! Turns what Ghostty says changed into rows for Adler to draw.

use adler::shell::{
    CellLook, Decoration, GridCell, GridCursor, GridCursorShape, GridLine, GridRow, GridUpdate,
};
use libghostty_vt::color::Rgb as Shade;
use libghostty_vt::render::{
    CellIteration, CellIterator, Cursor, Dirty, RowIterator, RowSelection,
};
use libghostty_vt::screen::{CellContentTag, CellWide};
use libghostty_vt::style::{Id, Style, StyleColor, Underline};
use libghostty_vt::terminal::CursorStyle;
use libghostty_vt::unicode::codepoint_width;
use libghostty_vt::{RenderState, Terminal, error::Result};

use super::colors::{Colors, Contrast, Rgb, mix, rgb};
use super::pictures::Pictures;

/// What is drawn over the text of a row.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Overlay {
    pub found: Vec<Span>,
    pub link: Vec<Span>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Span {
    pub row: u16,
    pub start: u16,
    /// The first column after it.
    pub end: u16,
    pub current: bool,
}

impl Span {
    fn covers(&self, column: u16) -> bool {
        (self.start..self.end).contains(&column)
    }
}

pub struct Painter {
    state: RenderState<'static>,
    rows: RowIterator<'static>,
    cells: CellIterator<'static>,
    contrast: Contrast,
    overlay: Overlay,
    composing: String,
    everything: bool,
    pub pictures: Pictures,
}

struct Ink<'a> {
    colors: &'a Colors,
    foreground: Rgb,
    background: Rgb,
    palette: &'a [Shade; 256],
}

impl Ink<'_> {
    fn resolve(&self, color: StyleColor, bold: bool) -> Option<Rgb> {
        match color {
            StyleColor::None => None,
            StyleColor::Palette(index) => {
                let bright = if bold && index.0 < 8 { 8 } else { 0 };
                Some(rgb(self.palette[usize::from(index.0 + bright)]))
            }
            StyleColor::Rgb(color) => Some(rgb(color)),
        }
    }
}

impl Painter {
    pub fn new() -> Result<Self> {
        Ok(Self {
            state: RenderState::new()?,
            rows: RowIterator::new()?,
            cells: CellIterator::new()?,
            contrast: Contrast::default(),
            overlay: Overlay::default(),
            composing: String::new(),
            everything: true,
            pictures: Pictures::new()?,
        })
    }

    pub fn repaint(&mut self) {
        self.everything = true;
    }

    pub fn show_over(&mut self, overlay: Overlay) {
        if self.overlay != overlay {
            self.overlay = overlay;
            self.everything = true;
        }
    }

    /// Shows what an input method is still putting together at the cursor.
    pub fn compose(&mut self, text: String) {
        self.composing = text;
        self.everything = true;
    }

    pub fn paint(
        &mut self,
        terminal: &Terminal<'static>,
        colors: &Colors,
        cell: [u32; 2],
        grid: u32,
    ) -> Result<(GridUpdate, bool)> {
        self.pictures.play(terminal)?;
        let snapshot = self.state.update(terminal)?;
        let current = snapshot.colors()?;
        let ink = Ink {
            colors,
            foreground: rgb(current.foreground),
            background: rgb(current.background),
            palette: &current.palette,
        };
        let everything = std::mem::take(&mut self.everything)
            || !self.composing.is_empty()
            || snapshot.dirty()? == Dirty::Full;
        let state = snapshot.cursor()?;
        let cursor = cursor(state, current.cursor, colors);
        let composed = cursor.filter(|_| !self.composing.is_empty());
        let mut changed = Vec::new();
        let mut rows = self.rows.update(&snapshot)?;
        let mut index = 0;
        while let Some(row) = rows.next() {
            if everything || row.dirty()? {
                let mut painted = paint_row(
                    self.cells.update(row)?,
                    row.selection()?,
                    &ink,
                    &mut self.contrast,
                    &self.overlay,
                    index,
                )?;
                if let Some(cursor) = composed.filter(|cursor| cursor.row == index) {
                    painted = with_composition(painted, &self.composing, cursor.column, &ink);
                }
                changed.push((index, painted));
                row.set_dirty(false)?;
            }
            index += 1;
        }
        snapshot.set_dirty(Dirty::Clean)?;
        let update = GridUpdate {
            grid,
            rows: index,
            changed,
            cursor: cursor.filter(|_| composed.is_none()),
            pictures: self.pictures.changed(terminal, &snapshot, cell)?,
        };
        Ok((update, state.blinking))
    }
}

fn cursor(cursor: Cursor, color: Option<Shade>, colors: &Colors) -> Option<GridCursor> {
    let at = cursor.viewport.filter(|_| cursor.visible)?;
    Some(GridCursor {
        column: at.x - u16::from(at.at_wide_tail),
        row: at.y,
        cells: 1 + u8::from(at.at_wide_tail),
        shape: match cursor.visual_style {
            CursorStyle::Bar => GridCursorShape::Bar,
            CursorStyle::Underline => GridCursorShape::Underline,
            _ => GridCursorShape::Block,
        },
        color: color.map_or(colors.cursor, rgb),
        text: colors.cursor_text,
    })
}

fn paint_row(
    mut cells: CellIteration<'_, '_>,
    selection: Option<RowSelection>,
    ink: &Ink<'_>,
    contrast: &mut Contrast,
    overlay: &Overlay,
    row: u16,
) -> Result<GridRow> {
    let mut painted = GridRow::default();
    let mut known: Option<(Id, Style)> = None;
    let mut column = 0;
    let mut cluster = String::new();
    let found: Vec<_> = overlay
        .found
        .iter()
        .filter(|span| span.row == row)
        .collect();
    let link: Vec<_> = overlay.link.iter().filter(|span| span.row == row).collect();
    while let Some(cell) = cells.next() {
        let raw = cell.raw_cell()?;
        let style = if raw.has_styling()? {
            let id = raw.style_id()?;
            match known {
                Some((last, style)) if last == id => style,
                _ => {
                    let style = cell.style()?;
                    known = Some((id, style));
                    style
                }
            }
        } else {
            Style::default()
        };
        let start = painted.text.len();
        let only_background = match raw.content_tag()? {
            CellContentTag::Codepoint => {
                if !style.invisible
                    && let Some(letter) = Some(raw.codepoint()?).filter(|&c| c != '\0')
                {
                    painted.text.push(letter);
                }
                false
            }
            CellContentTag::CodepointGrapheme => {
                if !style.invisible {
                    cell.graphemes_utf8(&mut cluster)?;
                    painted.text.push_str(within_a_cell(&cluster));
                }
                false
            }
            _ => true,
        };
        let mut text = ink
            .resolve(style.fg_color, style.bold)
            .unwrap_or(ink.foreground);
        let mut behind = if only_background {
            cell.bg_color()?.map(rgb)
        } else {
            ink.resolve(style.bg_color, false)
        };
        if style.inverse {
            let swapped = behind.unwrap_or(ink.background);
            behind = Some(text);
            text = swapped;
        }
        let selected = selection.is_some_and(|s| (s.start_x..=s.end_x).contains(&column));
        if selected {
            behind = Some(ink.colors.selection);
            text = ink.colors.selected_text;
        } else if let Some(span) = found.iter().find(|span| span.covers(column)) {
            behind = Some(if span.current {
                ink.colors.current
            } else {
                ink.colors.found
            });
        }
        if behind.is_none() && ink.background != ink.colors.background {
            behind = Some(ink.background);
        }
        let surface = behind.unwrap_or(ink.background);
        if style.faint {
            text = mix(text, surface, 0.5);
        } else if !ink.colors.dark && painted.text.len() > start {
            text = contrast.readable(text, surface);
        }
        let underline = if link.iter().any(|span| span.covers(column)) {
            Some((GridLine::Straight, text))
        } else {
            let line = match style.underline {
                Underline::Single => Some(GridLine::Straight),
                Underline::Double => Some(GridLine::Double),
                Underline::Curly => Some(GridLine::Other(Decoration::Curly)),
                Underline::Dotted => Some(GridLine::Other(Decoration::Dotted)),
                Underline::Dashed => Some(GridLine::Other(Decoration::Dashed)),
                _ => None,
            };
            line.map(|line| {
                (
                    line,
                    ink.resolve(style.underline_color, false).unwrap_or(text),
                )
            })
        };
        painted.cells.push(GridCell {
            bytes: (painted.text.len() - start) as u8,
            cells: match raw.wide()? {
                CellWide::Wide => 2,
                CellWide::SpacerTail => 0,
                _ => 1,
            },
            look: CellLook {
                bold: style.bold,
                italic: style.italic,
            },
            color: text,
            background: behind,
            underline,
            strikethrough: style.strikethrough,
        });
        column += 1;
    }
    Ok(painted)
}

/// Leaves out some of the marks on a character that has more of them than a cell holds.
fn within_a_cell(cluster: &str) -> &str {
    &cluster[..cluster.floor_char_boundary(usize::from(u8::MAX))]
}

fn with_composition(row: GridRow, composing: &str, column: u16, ink: &Ink<'_>) -> GridRow {
    let mut composed = GridRow::default();
    let mut start = 0;
    let columns = row.cells.len();
    let mut rest = Vec::with_capacity(columns);
    for cell in row.cells {
        let end = start + usize::from(cell.bytes);
        rest.push((&row.text[start..end], cell));
        start = end;
    }
    let letter = |bytes, cells| GridCell {
        bytes,
        cells,
        look: CellLook::default(),
        color: ink.foreground,
        background: None,
        underline: Some((GridLine::Straight, ink.foreground)),
        strikethrough: false,
    };
    for (text, cell) in &rest[..usize::from(column).min(columns)] {
        composed.text.push_str(text);
        composed.cells.push(*cell);
    }
    for typed in composing.chars() {
        let cells = if is_wide(typed) { 2 } else { 1 };
        composed.text.push(typed);
        composed.cells.push(letter(typed.len_utf8() as u8, cells));
        if cells == 2 {
            composed.cells.push(letter(0, 0));
        }
    }
    for (text, cell) in rest.iter().skip(composed.cells.len()) {
        composed.text.push_str(text);
        composed.cells.push(*cell);
    }
    while composed.cells.len() > columns {
        let last = composed.cells.pop().expect("there are more than fit");
        let length = composed.text.len() - usize::from(last.bytes);
        composed.text.truncate(length);
    }
    composed
}

fn is_wide(letter: char) -> bool {
    codepoint_width(letter) == 2
}
