use std::ops::Range;

use libghostty_vt::error::Result;
use libghostty_vt::fmt::Formatter;
use libghostty_vt::point::{Coordinate, Point};
use libghostty_vt::terminal::ScrollViewport;
use libghostty_vt::unicode::grapheme_width;
use regex::{Regex, RegexBuilder};

use super::paint::{Overlay, Span};
use super::{Engine, Terminal};

const MOST: usize = 100_000;

pub struct Find {
    pattern: Option<Regex>,
    text: String,
    /// Where each row starts in the text. Rows that go on in the next have no break between them.
    rows: Vec<usize>,
    found: Vec<Range<usize>>,
    current: usize,
}

impl Find {
    pub fn new(query: &str, match_case: bool, regex: bool) -> Self {
        let pattern = if regex {
            query.to_owned()
        } else {
            regex::escape(query)
        };
        let pattern = (!query.is_empty())
            .then(|| {
                RegexBuilder::new(&pattern)
                    .case_insensitive(!match_case)
                    .multi_line(true)
                    .build()
                    .ok()
            })
            .flatten();
        Self {
            pattern,
            text: String::new(),
            rows: Vec::new(),
            found: Vec::new(),
            current: 0,
        }
    }

    pub fn search(&mut self, terminal: &Terminal) -> Result<()> {
        let Some(pattern) = &self.pattern else {
            return Ok(());
        };
        let before = self.found.get(self.current).map(|found| found.start);
        (self.text, self.rows) = read(terminal)?;
        self.found = pattern
            .find_iter(&self.text)
            .map(|found| found.range())
            .filter(|found| !found.is_empty())
            .take(MOST)
            .collect();
        if let Some(before) = before {
            let at = self.found.partition_point(|found| found.start < before);
            self.current = at.min(self.found.len().saturating_sub(1));
        }
        Ok(())
    }

    /// Starts at the last match that is not further down than a row.
    pub fn start_above(&mut self, row: usize) {
        let end = self.rows.get(row).copied().unwrap_or(self.text.len());
        let above = self.found.partition_point(|found| found.start < end);
        self.current = above.saturating_sub(1);
    }

    pub fn step(&mut self, back: bool) {
        let count = self.found.len();
        if count > 0 {
            self.current = (self.current + if back { count - 1 } else { 1 }) % count;
        }
    }

    /// Which match is the current one, and out of how many.
    pub fn position(&self) -> (usize, usize) {
        (self.current, self.found.len())
    }

    pub fn current_row(&self) -> Option<usize> {
        Some(self.row_of(self.found.get(self.current)?.start))
    }

    fn row_of(&self, offset: usize) -> usize {
        self.rows.partition_point(|&start| start <= offset) - 1
    }

    pub fn spans(&self, top: usize, height: usize) -> Vec<Span> {
        let Some(&from) = self.rows.get(top) else {
            return Vec::new();
        };
        let to = self.end_of(top + height - 1);
        let first = self.found.partition_point(|found| found.end <= from);
        self.found[first..]
            .iter()
            .enumerate()
            .take_while(|(_, found)| found.start < to)
            .flat_map(|(index, found)| {
                let current = first + index == self.current;
                let rows = self.row_of(found.start)..=self.row_of(found.end - 1);
                rows.filter(move |row| (top..top + height).contains(row))
                    .map(move |row| {
                        let start = self.rows[row];
                        let within = found.start.max(start)..found.end.min(self.end_of(row));
                        Span {
                            row: (row - top) as u16,
                            start: columns(&self.text[start..within.start]),
                            end: columns(&self.text[start..within.end]),
                            current,
                        }
                    })
            })
            .collect()
    }

    fn end_of(&self, row: usize) -> usize {
        self.rows.get(row + 1).copied().unwrap_or(self.text.len())
    }
}

fn columns(text: &str) -> u16 {
    if text.is_ascii() {
        return text.len() as u16;
    }
    let letters: Vec<char> = text.chars().collect();
    let mut rest = letters.as_slice();
    let mut columns = 0;
    while !rest.is_empty() {
        let (read, width) = grapheme_width(rest);
        columns += u16::from(width);
        rest = &rest[read..];
    }
    columns
}

/// All the text in a terminal, and where each of its rows starts.
fn read(terminal: &Terminal) -> Result<(String, Vec<usize>)> {
    let (width, height) = (terminal.cols()?, terminal.total_rows()?);
    let bytes = Formatter::new(terminal)?.format_alloc(None)?;
    let lines = String::from_utf8_lossy(&bytes);
    let mut text = String::with_capacity(lines.len());
    let mut rows = Vec::with_capacity(height);
    for (index, line) in lines.split('\n').enumerate() {
        rows.push(text.len());
        text.push_str(line);
        let full = line.len() >= usize::from(width) - 1;
        let y = index as u32;
        if !full
            || !terminal
                .grid_ref(Point::Screen(Coordinate { x: 0, y }))?
                .row()?
                .is_wrapped()?
        {
            text.push('\n');
        }
    }
    Ok((text, rows))
}

impl Engine {
    pub fn find(&mut self, query: &str, match_case: bool, regex: bool) -> Result<()> {
        let mut find = Find::new(query, match_case, regex);
        find.search(&self.terminal)?;
        let (top, shown, _) = self.scroll()?;
        find.start_above((top + shown) as usize);
        self.find = Some(find);
        self.show_found()
    }

    pub fn find_next(&mut self, back: bool) -> Result<()> {
        if let Some(find) = &mut self.find {
            find.step(back);
        }
        self.show_found()
    }

    pub fn stop_finding(&mut self) -> Result<()> {
        self.find = None;
        self.overlay()
    }

    pub fn finding(&self) -> bool {
        self.find.is_some()
    }

    /// Looks through the terminal again, after more was written to it.
    pub fn find_again(&mut self) -> Result<()> {
        if let Some(find) = &mut self.find {
            find.search(&self.terminal)?;
        }
        self.overlay()
    }

    pub fn found(&self) -> Option<(usize, usize)> {
        self.find.as_ref().map(Find::position)
    }

    fn show_found(&mut self) -> Result<()> {
        if let Some(row) = self.find.as_ref().and_then(Find::current_row) {
            let (top, shown, _) = self.scroll()?;
            if !(top as usize..(top + shown) as usize).contains(&row) {
                let above = row.saturating_sub(shown as usize / 3);
                self.terminal.scroll_viewport(ScrollViewport::Row(above))?;
            }
        }
        self.overlay()
    }

    pub(super) fn changed(&mut self) -> Result<()> {
        if self.find.is_some() {
            self.overlay()?;
        }
        Ok(())
    }

    pub(super) fn overlay(&mut self) -> Result<()> {
        let (top, shown, _) = self.scroll()?;
        let found = self
            .find
            .as_ref()
            .map(|find| find.spans(top as usize, shown as usize))
            .unwrap_or_default();
        let link = self
            .link
            .iter()
            .flat_map(|link| link.spans.clone())
            .collect();
        self.painter.show_over(Overlay { found, link });
        Ok(())
    }
}
