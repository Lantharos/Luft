use std::sync::LazyLock;

use libghostty_vt::error::{Error, Result};
use libghostty_vt::grid_ref::GridRef;
use libghostty_vt::point::{Coordinate, Point};
use libghostty_vt::screen::CellWide;
use regex::Regex;

use super::Terminal;
use super::paint::Span;

/// The most rows of a wrapped line that are looked through on either side.
const REACH: u32 = 8;

static ADDRESS: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"(?:https?://|ftp://|sftp://|file://|mailto:)[^\s<>"'`{}|\\^\u{0}-\u{1f}]+"#)
        .expect("a valid pattern")
});

#[derive(Clone, Debug, PartialEq)]
pub struct Link {
    pub address: String,
    pub spans: Vec<Span>,
}

struct Letter {
    at: usize,
    row: u16,
    column: u16,
}

/// The link at a cell in sight, whether a program marked it as one or it only looks like it.
pub fn at(terminal: &Terminal, column: u16, row: u16) -> Result<Option<Link>> {
    let cell = |x, y| terminal.grid_ref(Point::Viewport(Coordinate { x, y }));
    let (width, height) = (terminal.cols()?, u32::from(terminal.rows()?));
    if column >= width || u32::from(row) >= height {
        return Ok(None);
    }
    let here = u32::from(row);
    let mut first = here;
    while first > 0 && here - first < REACH && cell(0, first - 1)?.row()?.is_wrapped()? {
        first -= 1;
    }
    let mut last = here;
    while last + 1 < height && last - here < REACH && cell(0, last)?.row()?.is_wrapped()? {
        last += 1;
    }
    let marked = address(&cell(column, here)?)?;
    let mut text = String::new();
    let mut letters = Vec::new();
    for y in first..=last {
        for x in 0..width {
            let place = cell(x, y)?;
            let part = place.cell()?;
            let letter = Letter {
                at: text.len(),
                row: y as u16,
                column: x,
            };
            if let Some(marked) = &marked {
                if part.has_hyperlink()? && address(&place)?.as_ref() == Some(marked) {
                    letters.push(letter);
                }
            } else if part.wide()? != CellWide::SpacerTail {
                text.push(match part.codepoint()? {
                    '\0' => ' ',
                    letter => letter,
                });
                letters.push(letter);
            }
        }
    }
    if let Some(address) = marked {
        let spans = spans(&letters);
        return Ok(Some(Link { address, spans }));
    }
    let Some(under) = letters
        .iter()
        .rfind(|letter| letter.row == row && letter.column <= column)
    else {
        return Ok(None);
    };
    Ok(ADDRESS.find_iter(&text).find_map(|found| {
        let address = without_punctuation(found.as_str());
        let range = found.start()..found.start() + address.len();
        range.contains(&under.at).then(|| {
            let from = letters.partition_point(|letter| letter.at < range.start);
            let to = letters.partition_point(|letter| letter.at < range.end);
            Link {
                address: address.to_owned(),
                spans: spans(&letters[from..to]),
            }
        })
    }))
}

fn address(place: &GridRef<'_>) -> Result<Option<String>> {
    if !place.cell()?.has_hyperlink()? {
        return Ok(None);
    }
    let mut buffer = vec![0; 256];
    let length = match place.hyperlink_uri(&mut buffer) {
        Err(Error::OutOfSpace { required }) => {
            buffer.resize(required, 0);
            place.hyperlink_uri(&mut buffer)?
        }
        length => length?,
    };
    buffer.truncate(length);
    Ok(String::from_utf8(buffer).ok().filter(|uri| !uri.is_empty()))
}

/// What ends a sentence isn't part of a link, and neither is a bracket that opened before it.
fn without_punctuation(mut address: &str) -> &str {
    loop {
        let shorter = address.trim_end_matches(['.', ',', ';', ':', '!', '?']);
        let shorter = [('(', ')'), ('[', ']')]
            .iter()
            .find_map(|&(open, close)| {
                let without = shorter.strip_suffix(close)?;
                (shorter.matches(close).count() > shorter.matches(open).count()).then_some(without)
            })
            .unwrap_or(shorter);
        if shorter.len() == address.len() {
            return address;
        }
        address = shorter;
    }
}

fn spans(letters: &[Letter]) -> Vec<Span> {
    letters
        .chunk_by(|a, b| a.row == b.row)
        .map(|row| Span {
            row: row[0].row,
            start: row[0].column,
            end: row[row.len() - 1].column + 1,
            current: false,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::without_punctuation;

    #[test]
    fn links_end_before_the_sentence_does() {
        assert_eq!(without_punctuation("https://a.b/c)."), "https://a.b/c");
        assert_eq!(
            without_punctuation("https://a.b/c_(d)"),
            "https://a.b/c_(d)"
        );
    }
}
