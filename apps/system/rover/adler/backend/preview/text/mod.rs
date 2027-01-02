pub mod snippet;
mod syntax;

use std::io::Read;

use adler::Type;
use gio::{Cancellable, File, glib, prelude::*};
use pulldown_cmark::{Event, Options, Parser, Tag, TagEnd};
use serde::Serialize;
use url::Url;

use super::pages;

/// What a part of a text is.
#[derive(Clone, Copy, PartialEq, Serialize, Type)]
#[serde(rename_all = "kebab-case")]
pub enum Style {
    EmptyArchive,
    File,
    Folder,
    Plain,
    Body,
    Row,
    Slide,
    Title,
    Heading,
    Code,
    Link,
    /// A picture on this computer.
    Picture,
    /// A picture somewhere else, by its address.
    Remote,
}

/// What is written in a file.
#[derive(Serialize, Default, Type)]
pub struct Text {
    pub blocks: Vec<(Style, String)>,
    pub truncated: bool,
    /// The first part of a program, in color.
    lines: Vec<syntax::Line>,
}

pub fn read(file: &File, formatted: bool, compact: bool) -> Result<Option<Text>, glib::Error> {
    let ext = file
        .basename()
        .as_deref()
        .map(pages::extension)
        .unwrap_or_default();
    if pages::is_office(&ext) {
        return Ok(super::local_file(file).and_then(|path| pages::office(&path, compact)));
    }
    let html = formatted && matches!(ext.as_str(), "html" | "htm" | "xhtml");
    if !compact
        && let Some(path) = file.path()
        && rover_lib::is_archive(&path)
        && let Some(path) = super::local_file(file)
        && let Some(contents) = rover_lib::archive_listing(&path)
    {
        return Ok(Some(Text {
            blocks: if contents.entries.is_empty() {
                vec![(Style::EmptyArchive, "0".to_string())]
            } else {
                contents
                    .entries
                    .into_iter()
                    .map(|(folder, name)| (if folder { Style::Folder } else { Style::File }, name))
                    .collect()
            },
            truncated: contents.truncated,
            lines: Vec::new(),
        }));
    }
    let limit = match (compact, html) {
        (true, true) => 64 * 1024,
        (true, false) => 2048,
        (false, _) => 256 * 1024,
    };
    let mut bytes = Vec::new();
    file.read(Cancellable::NONE)?
        .into_read()
        .take(limit + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| glib::Error::new(gio::IOErrorEnum::Failed, &e.to_string()))?;
    if bytes[..bytes.len().min(8192)].contains(&0) {
        return Ok(None);
    }
    let truncated = bytes.len() > limit as usize;
    bytes.truncate(limit as usize);
    let source = String::from_utf8_lossy(&bytes);
    if html {
        let mut text = pages::html(&source);
        text.truncated |= truncated;
        return Ok((!text.blocks.is_empty()).then_some(text));
    }
    let markdown = formatted;
    let (lines, offset) = if !compact && !markdown {
        file.basename()
            .and_then(|name| syntax::highlight(&name, &source))
            .unwrap_or_default()
    } else {
        Default::default()
    };
    let blocks = if markdown {
        blocks(&source, file, compact)
    } else if source.len() > offset {
        vec![(Style::Plain, source[offset..].to_owned())]
    } else {
        Vec::new()
    };
    Ok(Some(Text {
        blocks,
        truncated,
        lines,
    }))
}

fn blocks(source: &str, file: &File, compact: bool) -> Vec<(Style, String)> {
    let mut blocks = Vec::new();
    let base = Url::parse(&file.uri()).ok();
    let mut buffer = String::new();
    let mut style = Style::Body;
    let mut lists = Vec::new();
    let mut links = Vec::new();
    let flush =
        |blocks: &mut Vec<(Style, String)>, buffer: &mut String, style, links: &mut Vec<String>| {
            if !buffer.is_empty() {
                blocks.push((style, std::mem::take(buffer)));
                blocks.extend(links.drain(..).map(|href| (Style::Link, href)));
            }
        };
    for event in Parser::new_ext(
        source,
        Options::ENABLE_TASKLISTS | Options::ENABLE_STRIKETHROUGH,
    ) {
        match event {
            Event::Start(Tag::Image { dest_url, .. }) if !compact => {
                flush(&mut blocks, &mut buffer, style, &mut links);
                if let Some(url) = base.as_ref().and_then(|b| b.join(&dest_url).ok()) {
                    match url.scheme() {
                        "file" if !dest_url.starts_with('/') && Url::parse(&dest_url).is_err() => {
                            if let Some(path) = super::local_file(&File::for_uri(url.as_str()))
                                && let Ok(path) = path.into_os_string().into_string()
                            {
                                blocks.push((Style::Picture, path));
                            }
                        }
                        "https" => blocks.push((Style::Remote, url.to_string())),
                        "http" => blocks.push((Style::Link, url.to_string())),
                        _ => {}
                    }
                }
            }
            Event::Start(Tag::Link { dest_url, .. }) => {
                if let Ok(link) = url::Url::parse(&dest_url)
                    && matches!(link.scheme(), "https" | "http" | "mailto")
                {
                    links.push(link.to_string());
                }
            }
            Event::Start(Tag::Heading { level, .. }) => {
                style = if level as u8 == 1 {
                    Style::Title
                } else {
                    Style::Heading
                };
            }
            Event::Start(Tag::CodeBlock(_)) => style = Style::Code,
            Event::Start(Tag::List(start)) => {
                flush(&mut blocks, &mut buffer, style, &mut links);
                lists.push(start);
            }
            Event::End(TagEnd::List(_)) => {
                lists.pop();
            }
            Event::Start(Tag::Item) => {
                if let Some(Some(index)) = lists.last_mut() {
                    buffer.push_str(&format!("{index}. "));
                    *index += 1;
                } else {
                    buffer.push_str("•  ");
                }
            }
            Event::Text(value)
            | Event::Code(value)
            | Event::Html(value)
            | Event::InlineHtml(value) => buffer.push_str(&value),
            Event::TaskListMarker(done) => buffer.push_str(if done { "☑ " } else { "☐ " }),
            Event::SoftBreak => buffer.push(' '),
            Event::HardBreak => buffer.push('\n'),
            Event::End(
                TagEnd::Heading(_) | TagEnd::CodeBlock | TagEnd::Item | TagEnd::Paragraph,
            ) => {
                flush(&mut blocks, &mut buffer, style, &mut links);
                style = Style::Body;
            }
            _ => {}
        }
    }
    flush(&mut blocks, &mut buffer, style, &mut links);
    blocks
}
