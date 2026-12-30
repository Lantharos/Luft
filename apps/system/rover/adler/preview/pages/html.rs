use scraper::{ElementRef, Html};

use super::{Page, Text};

fn flush(text: &mut Page, kind: &'static str, line: &mut String) {
    if line.is_empty() {
        return;
    }
    let value = if kind == "code" {
        std::mem::take(line)
    } else {
        line.split_whitespace().collect::<Vec<_>>().join(" ")
    };
    line.clear();
    text.push(kind, value);
}

fn visit(
    element: ElementRef<'_>,
    text: &mut Page,
    line: &mut String,
    parent: &'static str,
    depth: usize,
) {
    if depth >= 80 || text.text.truncated {
        return;
    }
    if element.attr("hidden").is_some() || element.attr("aria-hidden") == Some("true") {
        return;
    }
    let block = match element.value().name() {
        "script" | "style" | "head" | "noscript" | "template" | "svg" | "iframe" | "object" => {
            return;
        }
        "h1" => Some("title"),
        "h2" | "h3" | "h4" | "h5" | "h6" => Some("heading"),
        "pre" => Some("code"),
        "p" | "li" | "div" | "article" | "section" | "br" | "tr" | "blockquote" | "main"
        | "header" | "footer" => Some("body"),
        "td" | "th" => {
            line.push(' ');
            None
        }
        _ => None,
    };
    let kind = block.unwrap_or(parent);
    if block.is_some() {
        flush(text, parent, line);
    }
    for child in element.children() {
        if let Some(value) = child.value().as_text() {
            line.push_str(value);
        } else if let Some(child) = ElementRef::wrap(child) {
            visit(child, text, line, kind, depth + 1);
        }
    }
    if block.is_some() {
        flush(text, kind, line);
    }
}

pub(super) fn read(source: &str) -> Text {
    let doc = Html::parse_document(source);
    let mut text = Page::new(false);
    let mut line = String::new();
    visit(doc.root_element(), &mut text, &mut line, "body", 0);
    flush(&mut text, "body", &mut line);
    text.text
}
