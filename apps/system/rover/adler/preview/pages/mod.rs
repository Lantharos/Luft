mod cover;
mod html;
mod office;

use super::text::Text;
use std::path::Path;

pub(super) use cover::thumbnail;

struct Page {
    text: Text,
    remaining: usize,
}

impl Page {
    fn new(compact: bool) -> Self {
        Self {
            text: Text::default(),
            remaining: if compact { 4096 } else { 256 * 1024 },
        }
    }

    fn push(&mut self, kind: &'static str, mut value: String) -> bool {
        if self.text.blocks.len() >= 2048 || self.remaining == 0 {
            self.text.truncated = true;
            return false;
        }
        if value.len() > self.remaining {
            value.truncate(value.floor_char_boundary(self.remaining));
            self.text.truncated = true;
        }
        if !value.trim().is_empty() {
            self.remaining -= value.len();
            self.text.blocks.push((kind, value));
        }
        !self.text.truncated
    }
}

pub(super) fn extension(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
}

pub(super) fn is_markup(extension: &str) -> bool {
    matches!(
        extension,
        "md" | "markdown" | "mdx" | "html" | "htm" | "xhtml"
    )
}

pub(super) fn is_office(extension: &str) -> bool {
    matches!(
        extension,
        "docx" | "docm" | "pptx" | "pptm" | "ppsx" | "xlsx" | "xlsm" | "odt" | "odp" | "ods"
    )
}

pub(super) fn office(path: &Path, compact: bool) -> Option<Text> {
    office::read(path, &extension(path), compact)
}

pub(super) fn html(source: &str) -> Text {
    html::read(source)
}
