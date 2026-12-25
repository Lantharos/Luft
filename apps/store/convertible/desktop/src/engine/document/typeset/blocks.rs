use pulldown_cmark::{Event, HeadingLevel, Tag, TagEnd};

use super::fonts::Face;
use super::{BODY_SIZE, INDENT};
use crate::engine::document::text::parser;

pub struct Span {
    pub text: String,
    pub face: Face,
}

pub enum Block {
    Text {
        spans: Vec<Span>,
        size: f32,
        indent: f32,
        marker: Option<String>,
    },
    Code(String),
    Rule,
}

#[derive(Default)]
struct Collector {
    blocks: Vec<Block>,
    spans: Vec<Span>,
    bold: u32,
    size: Option<f32>,
    code: Option<String>,
    lists: Vec<Option<u64>>,
    marker: Option<String>,
    quote: u32,
}

fn heading_size(level: HeadingLevel) -> f32 {
    match level {
        HeadingLevel::H1 => 22.0,
        HeadingLevel::H2 => 17.0,
        HeadingLevel::H3 => 14.0,
        _ => 12.0,
    }
}

impl Collector {
    fn push_text(&mut self, text: &str, face: Option<Face>) {
        if let Some(code) = &mut self.code {
            code.push_str(text);
            return;
        }
        let face = face.unwrap_or(if self.bold > 0 || self.size.is_some() {
            Face::Bold
        } else {
            Face::Regular
        });
        self.spans.push(Span {
            text: text.to_owned(),
            face,
        });
    }

    fn flush(&mut self) {
        if self.spans.is_empty() {
            return;
        }
        let indent = (self.lists.len() as f32 + self.quote as f32) * INDENT;
        self.blocks.push(Block::Text {
            spans: std::mem::take(&mut self.spans),
            size: self.size.unwrap_or(BODY_SIZE),
            indent,
            marker: self.marker.take(),
        });
    }

    fn event(&mut self, event: Event<'_>) {
        match event {
            Event::Start(Tag::Heading { level, .. }) => self.size = Some(heading_size(level)),
            Event::End(TagEnd::Heading(_)) => {
                self.flush();
                self.size = None;
            }
            Event::End(TagEnd::Paragraph | TagEnd::TableRow | TagEnd::TableHead) => self.flush(),
            Event::End(TagEnd::TableCell) => self.push_text("    ", None),
            Event::Start(Tag::Strong) => self.bold += 1,
            Event::End(TagEnd::Strong) => self.bold -= 1,
            Event::Start(Tag::BlockQuote(_)) => self.quote += 1,
            Event::End(TagEnd::BlockQuote(_)) => self.quote -= 1,
            Event::Start(Tag::List(first)) => {
                self.flush();
                self.lists.push(first);
            }
            Event::End(TagEnd::List(_)) => {
                self.lists.pop();
            }
            Event::Start(Tag::Item) => {
                self.flush();
                self.marker = Some(match self.lists.last_mut() {
                    Some(Some(number)) => {
                        *number += 1;
                        format!("{}.", *number - 1)
                    }
                    _ => "•".to_owned(),
                });
            }
            Event::End(TagEnd::Item) => self.flush(),
            Event::Start(Tag::CodeBlock(_)) => self.code = Some(String::new()),
            Event::End(TagEnd::CodeBlock) => {
                if let Some(code) = self.code.take() {
                    self.blocks.push(Block::Code(code));
                }
            }
            Event::Text(text) => self.push_text(&text, None),
            Event::Code(text) => self.push_text(&text, Some(Face::Mono)),
            Event::SoftBreak => self.push_text(" ", None),
            Event::HardBreak => self.flush(),
            Event::Rule => self.blocks.push(Block::Rule),
            _ => {}
        }
    }
}

impl Block {
    pub fn texts(&mut self) -> Vec<(&mut String, Face)> {
        match self {
            Self::Text { spans, .. } => spans
                .iter_mut()
                .map(|span| (&mut span.text, span.face))
                .collect(),
            Self::Code(code) => vec![(code, Face::Mono)],
            Self::Rule => Vec::new(),
        }
    }
}

pub fn collect(markdown: &str) -> Vec<Block> {
    let mut collector = Collector::default();
    parser(markdown).for_each(|event| collector.event(event));
    collector.flush();
    collector.blocks
}
