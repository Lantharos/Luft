//! Icons apps keep in their folder, such as `discord.png` at the top or
//! `share/icons/hicolor/512x512/apps/zed.png`.

use std::fs;
use std::path::Path;

use super::launcher::IMAGE_EXTENSIONS;
use crate::apps::appimage::{Icon, IconSize};

const MAX_DEPTH: usize = 6;
const MAX_ENTRIES: usize = 8192;
const SKIPPED: [&str; 2] = ["node_modules", "locales"];

struct Search<'a> {
    names: &'a [&'a str],
    visited: usize,
    found: Vec<(usize, Icon)>,
}

impl Search<'_> {
    fn walk(&mut self, folder: &Path, depth: usize) {
        let Ok(entries) = fs::read_dir(folder) else {
            return;
        };
        for entry in entries.flatten() {
            self.visited += 1;
            if self.visited > MAX_ENTRIES {
                return;
            }
            let path = entry.path();
            let name = entry.file_name();
            let name = name.to_string_lossy();
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            if kind.is_dir() {
                if depth < MAX_DEPTH && !name.starts_with('.') && !SKIPPED.contains(&&*name) {
                    self.walk(&path, depth + 1);
                }
            } else if let Some(icon) = self.icon(&path) {
                self.found.push(icon);
            }
        }
    }

    fn icon(&self, path: &Path) -> Option<(usize, Icon)> {
        let stem = path.file_stem()?.to_str()?;
        let rank = self.names.iter().position(|name| *name == stem)?;
        let extension = *IMAGE_EXTENSIONS
            .iter()
            .find(|extension| path.extension().is_some_and(|found| found == **extension))?;
        let bytes = fs::read(path).ok()?;
        let size = match extension {
            "svg" => IconSize::Scalable,
            _ => IconSize::of_png(&bytes)?,
        };
        Some((
            rank,
            Icon {
                bytes,
                extension,
                size,
            },
        ))
    }
}

/// The best icon in the folder named one of `names`, the earlier names first.
pub fn find(folder: &Path, names: &[&str]) -> Option<Icon> {
    let mut search = Search {
        names,
        visited: 0,
        found: Vec::new(),
    };
    search.walk(folder, 0);
    let best = search.found.iter().map(|(rank, _)| *rank).min()?;
    search
        .found
        .into_iter()
        .filter(|(rank, _)| *rank == best)
        .map(|(_, icon)| icon)
        .max_by_key(|icon| icon.size)
}
