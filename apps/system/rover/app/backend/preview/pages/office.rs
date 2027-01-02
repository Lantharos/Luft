use std::fs::File;
use std::io::Read;
use std::path::Path;

use roxmltree::{Document, Node, ParsingOptions};
use zip::ZipArchive;

use super::{Page, Style, Text};

struct Package {
    archive: ZipArchive<File>,
    remaining: u64,
    truncated: bool,
}

impl Package {
    fn xml(&mut self, name: &str) -> Option<String> {
        let file = self.archive.by_name(name).ok()?;
        if file.size() > self.remaining {
            self.truncated = true;
            return None;
        }
        let mut xml = String::new();
        file.take(self.remaining + 1)
            .read_to_string(&mut xml)
            .ok()?;
        self.remaining = self.remaining.checked_sub(xml.len() as u64)?;
        Some(xml)
    }
}

fn parse(xml: &str) -> Option<Document<'_>> {
    Document::parse_with_options(
        xml,
        ParsingOptions {
            nodes_limit: 180_000,
            ..Default::default()
        },
    )
    .ok()
}

fn paragraph(node: Node<'_, '_>) -> String {
    let mut value = String::new();
    for n in node.descendants().filter(Node::is_element) {
        match n.tag_name().name() {
            "t" => value.push_str(n.text().unwrap_or_default()),
            "tab" => value.push('\t'),
            "br" => value.push('\n'),
            _ => {}
        }
    }
    value.trim().to_owned()
}

fn word(xml: &str, text: &mut Page) -> Option<()> {
    let doc = parse(xml)?;
    for node in doc.descendants().filter(|n| n.tag_name().name() == "p") {
        let style = node
            .descendants()
            .find(|n| n.tag_name().name() == "pStyle")
            .and_then(|n| n.attributes().find(|a| a.name() == "val"))
            .map(|a| a.value().to_ascii_lowercase())
            .unwrap_or_default();
        let kind = match style.as_str() {
            "title" | "heading1" => Style::Title,
            s if s.starts_with("heading") => Style::Heading,
            _ => Style::Body,
        };
        if !text.push(kind, paragraph(node)) {
            break;
        }
    }
    Some(())
}

fn ordered_parts(
    package: &mut Package,
    root: &str,
    manifest: &str,
    tag: &str,
    prefix: &str,
) -> Option<Vec<String>> {
    let list = package.xml(&format!("{root}/{manifest}.xml"))?;
    let relationships = package.xml(&format!("{root}/_rels/{manifest}.xml.rels"))?;
    let rels = parse(&relationships)?;
    let paths: std::collections::HashMap<_, _> = rels
        .descendants()
        .filter(Node::is_element)
        .filter_map(|node| {
            let target = node.attribute("Target")?;
            let relative = target
                .strip_prefix('/')
                .and_then(|p| p.strip_prefix(root))
                .and_then(|p| p.strip_prefix('/'))
                .unwrap_or(target);
            let index = relative
                .strip_prefix(prefix)?
                .strip_suffix(".xml")?
                .parse::<u32>()
                .ok()?;
            Some((node.attribute("Id")?, index))
        })
        .collect();
    let doc = parse(&list)?;
    let order = doc
        .descendants()
        .filter(|node| node.tag_name().name() == tag)
        .filter_map(|node| {
            let id = node
                .attributes()
                .find(|attr| attr.name() == "id" && attr.namespace().is_some())?
                .value();
            Some(format!("{root}/{prefix}{}.xml", paths.get(id)?))
        })
        .collect();
    Some(order)
}

fn slides(package: &mut Package, text: &mut Page, compact: bool) -> Option<()> {
    let names = ordered_parts(package, "ppt", "presentation", "sldId", "slides/slide")?;
    package.truncated |= names.len() > 256;
    for name in names.into_iter().take(if compact { 1 } else { 256 }) {
        let Some(xml) = package.xml(&name) else { break };
        let doc = parse(&xml)?;
        let mut first = true;
        for p in doc.descendants().filter(|n| n.tag_name().name() == "p") {
            let value = paragraph(p);
            if value.is_empty() {
                continue;
            }
            if !text.push(if first { Style::Slide } else { Style::Body }, value) {
                return Some(());
            }
            first = false;
        }
    }
    Some(())
}

fn open_document(xml: &str, text: &mut Page) -> Option<()> {
    let doc = parse(xml)?;
    let mut slide = false;
    for node in doc.descendants().filter(Node::is_element) {
        let kind = match node.tag_name().name() {
            "page" => {
                slide = true;
                continue;
            }
            "p" | "h" if slide => Style::Slide,
            "p" => Style::Body,
            "h" => Style::Heading,
            _ => continue,
        };
        let value: String = node
            .descendants()
            .filter(Node::is_text)
            .filter_map(|n| n.text())
            .collect();
        if value.trim().is_empty() {
            continue;
        }
        if !text.push(kind, value) {
            break;
        }
        slide = false;
    }
    Some(())
}

fn sheet(package: &mut Package, text: &mut Page) -> Option<()> {
    let mut strings = Vec::new();
    if let Some(xml) = package.xml("xl/sharedStrings.xml") {
        let doc = parse(&xml)?;
        strings.extend(
            doc.descendants()
                .filter(|n| n.tag_name().name() == "si")
                .map(paragraph),
        );
    }
    let sheets = ordered_parts(package, "xl", "workbook", "sheet", "worksheets/sheet")?;
    let xml = package.xml(sheets.first()?)?;
    let doc = parse(&xml)?;
    for row in doc.descendants().filter(|n| n.tag_name().name() == "row") {
        let mut line = String::new();
        let mut column = 0;
        for cell in row.children().filter(|n| n.tag_name().name() == "c") {
            let raw = cell
                .children()
                .find(|n| n.tag_name().name() == "v")
                .and_then(|n| n.text())
                .unwrap_or_default();
            let inline;
            let value = match cell.attribute("t") {
                Some("s") => raw
                    .parse::<usize>()
                    .ok()
                    .and_then(|i| strings.get(i))
                    .map_or("", String::as_str),
                Some("inlineStr") => {
                    inline = paragraph(cell);
                    &inline
                }
                _ => raw,
            };
            let position = cell
                .attribute("r")
                .and_then(|address| {
                    address
                        .bytes()
                        .take_while(u8::is_ascii_uppercase)
                        .try_fold(0usize, |n, b| {
                            n.checked_mul(26)?.checked_add((b - b'A' + 1) as usize)
                        })
                })
                .unwrap_or(column + 1)
                .max(column + 1);
            if position > 32 || line.len() > 4096 {
                text.text.truncated = true;
                break;
            }
            line.extend(std::iter::repeat_n('\t', position - column.max(1)));
            column = position;
            line.extend(
                value
                    .chars()
                    .take(512)
                    .map(|c| if c.is_whitespace() { ' ' } else { c }),
            );
        }
        if !text.push(Style::Row, line) {
            break;
        }
    }
    Some(())
}

pub fn read(path: &Path, extension: &str, compact: bool) -> Option<Text> {
    let file = File::open(path).ok()?;
    if file.metadata().ok()?.len() > (if compact { 32 } else { 128 }) * 1024 * 1024 {
        return None;
    }
    let mut package = Package {
        archive: ZipArchive::new(file).ok()?,
        remaining: if compact { 2 << 20 } else { 12 << 20 },
        truncated: false,
    };
    let mut text = Page::new(compact);
    match extension {
        "docx" | "docm" => word(&package.xml("word/document.xml")?, &mut text)?,
        "pptx" | "pptm" | "ppsx" => slides(&mut package, &mut text, compact)?,
        "xlsx" | "xlsm" => sheet(&mut package, &mut text)?,
        "odt" | "odp" | "ods" => open_document(&package.xml("content.xml")?, &mut text)?,
        _ => return None,
    }
    let mut text = text.text;
    text.truncated |= package.truncated;
    (!text.blocks.is_empty()).then_some(text)
}
