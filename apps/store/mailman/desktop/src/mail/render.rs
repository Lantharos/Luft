use std::collections::HashMap;
use std::path::{Path, PathBuf};

use mail_parser::{Message, MessageParser, MessagePart};
use serde::Serialize;
use specta::Type;

use super::{files, plain, sanitize};

const SNIPPET_LENGTH: usize = 180;

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    pub index: u32,
    pub name: String,
    pub mime: String,
    pub size: usize,
    pub inline: bool,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Rendered {
    pub html: String,
    pub plain: bool,
    pub designed: bool,
    pub remote: Vec<String>,
    pub trackers: usize,
    pub text: String,
    pub attachments: Vec<Attachment>,
}

pub fn parse(raw: &[u8]) -> Option<Message<'_>> {
    MessageParser::default().parse(raw)
}

pub fn text(message: &Message) -> String {
    message
        .body_text(0)
        .map(|text| text.into_owned())
        .unwrap_or_default()
}

pub fn html(message: &Message) -> Option<String> {
    message
        .html_body()
        .next()
        .filter(|part| part.is_content_type("text", "html"))
        .and_then(|part| part.text())
        .map(|html| html.into_owned())
}

/// The whole text of a mail as HTML, however many parts it came in.
pub fn whole_text(message: &Message) -> String {
    message
        .html_body()
        .filter_map(|part| {
            let text = part.text()?;
            if part.is_content_type("text", "html") {
                return Some(text.into_owned());
            }
            let lines: Vec<_> = text.trim_end().lines().map(plain::escape).collect();
            Some(format!("<p>{}</p>", lines.join("<br>")))
        })
        .collect()
}

/// Everything a message carries besides its text: its attachments, and after
/// them the pictures placed between its paragraphs.
pub fn pieces<'a>(message: &'a Message<'a>) -> impl Iterator<Item = MessagePart<'a>> {
    let between = message
        .html_body()
        .filter(|part| !part.is_text() && !part.is_attachment());
    message.attachments().chain(between)
}

pub fn content_id(part: &MessagePart) -> Option<String> {
    part.content_id()
        .map(|cid| cid.trim_matches(['<', '>']).to_owned())
}

pub fn render(raw: &[u8], parts: &Path) -> Option<Rendered> {
    let message = parse(raw)?;
    let text = text(&message);
    let html = html(&message);
    let inline = save_inline(&message, parts);
    let cleaned = match &html {
        Some(html) => sanitize::clean(html, &inline),
        None => sanitize::Cleaned {
            html: plain::to_html(&text),
            ..Default::default()
        },
    };
    Some(Rendered {
        attachments: attachments(&message, &cleaned.cids),
        plain: html.is_none(),
        html: cleaned.html,
        designed: cleaned.designed,
        remote: cleaned.remote,
        trackers: cleaned.trackers,
        text,
    })
}

fn attachments(message: &Message, referenced: &[String]) -> Vec<Attachment> {
    pieces(message)
        .enumerate()
        .filter(|(_, part)| !part.is_text() || part.attachment_name().is_some())
        .map(|(index, part)| Attachment {
            index: index as u32,
            name: part.attachment_name().unwrap_or("Attachment").to_owned(),
            mime: part
                .content_type()
                .map(|kind| {
                    format!(
                        "{}/{}",
                        kind.ctype(),
                        kind.subtype().unwrap_or("octet-stream")
                    )
                })
                .unwrap_or_else(|| "application/octet-stream".into()),
            size: part.decoded_len(),
            inline: content_id(&part).is_some_and(|cid| referenced.contains(&cid)),
        })
        .collect()
}

fn save_inline(message: &Message, folder: &Path) -> HashMap<String, PathBuf> {
    let mut saved = HashMap::new();
    for (index, part) in pieces(message).enumerate() {
        let (Some(cid), Some(extension)) = (content_id(&part), files::picture_extension(&part))
        else {
            continue;
        };
        let path = folder.join(format!("inline-{index}.{extension}"));
        if path.exists()
            || std::fs::create_dir_all(folder)
                .and_then(|_| std::fs::write(&path, part.decoded()))
                .is_ok()
        {
            saved.insert(cid, path);
        }
    }
    saved
}

pub fn attachment(raw: &[u8], index: u32) -> Option<(String, Vec<u8>)> {
    let message = parse(raw)?;
    let part = pieces(&message).nth(index as usize)?;
    Some((
        part.attachment_name().unwrap_or("Attachment").to_owned(),
        part.decoded().into_owned(),
    ))
}

pub struct Indexed {
    pub snippet: String,
    pub text: String,
}

pub fn index(raw: &[u8]) -> Indexed {
    let text = parse(raw)
        .and_then(|message| message.body_text(0).map(|text| text.into_owned()))
        .unwrap_or_default();
    let fresh = plain::without_quotes(&text);
    let snippet: String = fresh
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(SNIPPET_LENGTH)
        .collect();
    Indexed {
        snippet,
        text: fresh,
    }
}
