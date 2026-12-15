use gio::prelude::*;
use serde::Deserialize;

use crate::portal::Results;

pub const COLOR: &str = "color";
pub const MONOCHROME: &str = "monochrome";
pub const BY_HAND: &str = "by-hand";
const MARGINS: [(&str, f64); 3] = [("none", 0.0), ("narrow", 12.7), ("wide", 38.1)];

#[derive(Deserialize)]
pub struct Paper {
    pub keyword: String,
    pub name: String,
    pub width: f64,
    pub height: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Choices {
    pub printer: String,
    pub copies: i32,
    pub collate: bool,
    pub pages: String,
    pub ranges: String,
    pub orientation: String,
    pub sides: String,
    pub color_mode: String,
    pub margins: String,
    pub paper: Option<Paper>,
}

impl Choices {
    pub fn by_hand(&self) -> bool {
        self.sides == BY_HAND
    }

    pub fn margin(&self) -> Option<f64> {
        MARGINS
            .into_iter()
            .find(|(name, _)| *name == self.margins)
            .map(|(_, millimetres)| millimetres)
    }

    pub fn job(&self, ranges_applied: bool) -> Results {
        let mut job = Results::from([
            ("copies".into(), self.copies.to_variant()),
            ("collate".into(), self.collate.to_variant()),
        ]);
        for (key, value) in [
            ("sides", &self.sides),
            ("print-color-mode", &self.color_mode),
        ] {
            if !value.is_empty() && value != BY_HAND {
                job.insert(key.into(), value.to_variant());
            }
        }
        if let Some(paper) = &self.paper {
            job.insert("media".into(), paper.keyword.to_variant());
        }
        if !ranges_applied
            && self.pages == "ranges"
            && let Some(ranges) = parse_ranges(&self.ranges)
        {
            job.insert("page-ranges".into(), ranges.to_variant());
        }
        job
    }
}

fn page(text: &str) -> Option<i32> {
    text.trim().parse().ok().filter(|&page| page >= 1)
}

pub fn parse_ranges(text: &str) -> Option<Vec<(i32, i32)>> {
    let mut ranges = Vec::new();
    for part in text
        .split(',')
        .map(str::trim)
        .filter(|part| !part.is_empty())
    {
        let (start, end) = match part.split_once(['-', '–']) {
            Some((start, end)) => (page(start)?, page(end)?),
            None => (page(part)?, page(part)?),
        };
        if end < start {
            return None;
        }
        ranges.push((start, end));
    }
    (!ranges.is_empty()).then_some(ranges)
}
