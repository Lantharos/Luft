//! Markdown as the blocks it reads as.

use std::path::{Path, PathBuf};

use pulldown_cmark::{Alignment, CodeBlockKind, Event, Options, Parser, Tag, TagEnd};

use super::{Excerpt, excerpt, languages};

/// How tall a drawing without a size of its own is.
const DRAWING: u32 = 240;

#[adler::data]
#[derive(Clone, Default)]
pub struct Part {
    text: String,
    strong: bool,
    emphasis: bool,
    code: bool,
    href: Option<String>,
}

/// What stands before an item of a list.
#[adler::data]
#[derive(Clone, Copy, Default)]
pub enum Mark {
    /// It goes on with the item above.
    #[default]
    None,
    Dot,
    Number(u32),
    Box(bool),
}

/// Which side the cells of a column keep to.
#[adler::data]
#[derive(Clone, Copy)]
pub enum Side {
    Start,
    Center,
    End,
}

#[adler::data]
pub enum Block {
    Heading {
        level: u32,
        parts: Vec<Part>,
    },
    Paragraph {
        parts: Vec<Part>,
    },
    Quote {
        parts: Vec<Part>,
    },
    Item {
        depth: u32,
        mark: Mark,
        parts: Vec<Part>,
    },
    Code {
        lines: Excerpt,
    },
    /// The first row holds what the columns are called.
    Table {
        sides: Vec<Side>,
        rows: Vec<Vec<Vec<Part>>>,
    },
    Picture {
        path: PathBuf,
        label: String,
        width: Option<u32>,
        height: u32,
    },
    Rule,
}

enum Around {
    Item,
    Quote,
}

/// Reads a text whose pictures are found from `folder` on.
pub fn blocks(text: &str, folder: Option<&Path>) -> Vec<Block> {
    let mut reading = Reading {
        folder,
        ..Reading::default()
    };
    let options =
        Options::ENABLE_TASKLISTS | Options::ENABLE_TABLES | Options::ENABLE_STRIKETHROUGH;
    for event in Parser::new_ext(text, options) {
        reading.hear(event);
    }
    reading.blocks
}

#[derive(Default)]
struct Reading<'a> {
    folder: Option<&'a Path>,
    blocks: Vec<Block>,
    look: Part,
    parts: Vec<Part>,
    /// The next number of each list around this, or nothing for one without numbers.
    lists: Vec<Option<u32>>,
    around: Vec<Around>,
    mark: Mark,
    code: Option<(String, String)>,
    picture: Option<(String, String)>,
    sides: Vec<Side>,
    rows: Vec<Vec<Vec<Part>>>,
}

impl Reading<'_> {
    fn hear(&mut self, event: Event) {
        match event {
            Event::Start(tag) => self.start(tag),
            Event::End(tag) => self.end(tag),
            Event::TaskListMarker(checked) => self.mark = Mark::Box(checked),
            Event::Text(text) => match (&mut self.code, &mut self.picture) {
                (Some((_, code)), _) => code.push_str(&text),
                (None, Some((_, label))) => label.push_str(&text),
                (None, None) => self.say(&text, false),
            },
            Event::Code(text) => self.say(&text, true),
            Event::SoftBreak => self.say(" ", false),
            Event::HardBreak => self.say("\n", false),
            Event::Rule => self.blocks.push(Block::Rule),
            _ => {}
        }
    }

    fn start(&mut self, tag: Tag) {
        match tag {
            Tag::Strong => self.look.strong = true,
            Tag::Emphasis => self.look.emphasis = true,
            Tag::Link { dest_url, .. } => self.look.href = Some(dest_url.to_string()),
            Tag::List(first) => {
                self.flush();
                self.lists.push(first.map(|first| first as u32));
            }
            Tag::Item => {
                self.mark = match self.lists.last_mut() {
                    Some(Some(next)) => {
                        *next += 1;
                        Mark::Number(*next - 1)
                    }
                    _ => Mark::Dot,
                };
                self.around.push(Around::Item);
            }
            Tag::BlockQuote(_) => self.around.push(Around::Quote),
            Tag::CodeBlock(kind) => {
                self.flush();
                let language = match kind {
                    CodeBlockKind::Fenced(language) => language.to_string(),
                    CodeBlockKind::Indented => String::new(),
                };
                self.code = Some((language, String::new()));
            }
            Tag::Image { dest_url, .. } => {
                self.picture = Some((dest_url.to_string(), String::new()))
            }
            Tag::Table(sides) => {
                self.sides = sides
                    .into_iter()
                    .map(|side| match side {
                        Alignment::None | Alignment::Left => Side::Start,
                        Alignment::Center => Side::Center,
                        Alignment::Right => Side::End,
                    })
                    .collect();
            }
            Tag::TableHead | Tag::TableRow => self.rows.push(Vec::new()),
            _ => {}
        }
    }

    fn end(&mut self, tag: TagEnd) {
        match tag {
            TagEnd::Strong => self.look.strong = false,
            TagEnd::Emphasis => self.look.emphasis = false,
            TagEnd::Link => self.look.href = None,
            TagEnd::List(_) => {
                self.lists.pop();
            }
            TagEnd::Item | TagEnd::BlockQuote(_) => {
                self.flush();
                self.around.pop();
            }
            TagEnd::Paragraph => self.flush(),
            TagEnd::Heading(level) => {
                let parts = std::mem::take(&mut self.parts);
                self.blocks.push(Block::Heading {
                    level: level as u32,
                    parts,
                });
            }
            TagEnd::CodeBlock => {
                if let Some((language, text)) = self.code.take() {
                    let lines = excerpt(languages::of_block(&language), &text, usize::MAX);
                    self.blocks.push(Block::Code { lines });
                }
            }
            TagEnd::Image => {
                if let Some((source, label)) = self.picture.take() {
                    self.show(source, label);
                }
            }
            TagEnd::TableCell => {
                let cell = std::mem::take(&mut self.parts);
                if let Some(row) = self.rows.last_mut() {
                    row.push(cell);
                }
            }
            TagEnd::Table => {
                let (sides, rows) = (
                    std::mem::take(&mut self.sides),
                    std::mem::take(&mut self.rows),
                );
                self.blocks.push(Block::Table { sides, rows });
            }
            _ => {}
        }
    }

    fn say(&mut self, text: &str, code: bool) {
        self.parts.push(Part {
            text: text.to_string(),
            code,
            ..self.look.clone()
        });
    }

    /// Shows a picture that is on this computer, and links to one that isn’t.
    fn show(&mut self, source: String, label: String) {
        let path = self
            .folder
            .filter(|_| !source.contains("://") && self.rows.is_empty())
            .map(|folder| folder.join(&source))
            .filter(|path| path.is_file());
        let Some(path) = path else {
            let text = if label.is_empty() {
                source.clone()
            } else {
                label
            };
            return self.parts.push(Part {
                text,
                href: Some(source),
                ..self.look.clone()
            });
        };
        self.flush();
        let size = imagesize::size(&path).ok();
        self.blocks.push(Block::Picture {
            path,
            label,
            width: size.map(|size| size.width as u32),
            height: size.map_or(DRAWING, |size| size.height as u32),
        });
    }

    /// Ends the text that is being read.
    fn flush(&mut self) {
        if self.parts.iter().all(|part| part.text.trim().is_empty()) {
            return self.parts.clear();
        }
        let parts = std::mem::take(&mut self.parts);
        self.blocks.push(match self.around.last() {
            Some(Around::Quote) => Block::Quote { parts },
            Some(Around::Item) => Block::Item {
                depth: self.lists.len().saturating_sub(1) as u32,
                mark: std::mem::take(&mut self.mark),
                parts,
            },
            None => Block::Paragraph { parts },
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn marks(text: &str) -> Vec<(u32, Option<u32>)> {
        blocks(text, None)
            .into_iter()
            .filter_map(|block| match block {
                Block::Item {
                    depth,
                    mark: Mark::Number(number),
                    ..
                } => Some((depth, Some(number))),
                Block::Item { depth, .. } => Some((depth, None)),
                _ => None,
            })
            .collect()
    }

    #[test]
    fn an_item_keeps_its_number_through_what_is_inside_it() {
        let text = "3. one\n\n   more of it\n\n   - inside\n4. two\n";
        assert_eq!(
            marks(text),
            [(0, Some(3)), (0, None), (1, None), (0, Some(4))]
        );
    }
}
