use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};

use adler::{App, Saved, command};

use super::code::{Excerpt, excerpt, languages};
use super::documents::encoding;

/// Files and folders that were open lately, newest first.
#[adler::data]
#[derive(Clone, Default)]
pub struct Recent {
    pub files: Vec<PathBuf>,
    pub folders: Vec<PathBuf>,
}

pub static RECENT: Saved<Recent> = Saved::new("recent");

const FILES: usize = 40;
const FOLDERS: usize = 6;
/// How much of a file is read for the picture of it.
const SAMPLE: u64 = 8 * 1024;
const LINES: usize = 40;

/// A file with what it starts with.
#[adler::data]
pub struct Paper {
    path: PathBuf,
    prose: bool,
    excerpt: Excerpt,
}

impl Recent {
    fn put(list: &mut Vec<PathBuf>, path: &Path, most: usize) {
        list.retain(|known| known != path);
        list.insert(0, path.to_owned());
        list.truncate(most);
    }
}

pub fn opened_file(app: &App, path: &Path) {
    app.change(&RECENT, |recent| {
        Recent::put(&mut recent.files, path, FILES);
    });
}

pub fn opened_folder(app: &App, path: &Path) {
    app.change(&RECENT, |recent| {
        Recent::put(&mut recent.folders, path, FOLDERS);
    });
}

#[command]
pub fn forget(app: App, path: PathBuf) {
    app.change(&RECENT, |recent| {
        recent.files.retain(|known| *known != path);
        recent.folders.retain(|known| *known != path);
    });
}

/// The start of the first `most` recent files that are still there.
#[command]
pub async fn papers(app: App, most: u32) -> Vec<Paper> {
    let files = app.saved(&RECENT).files;
    adler::blocking(move || {
        files
            .into_iter()
            .filter_map(paper)
            .take(most as usize)
            .collect()
    })
    .await
}

fn paper(path: PathBuf) -> Option<Paper> {
    let mut sample = Vec::new();
    File::open(&path)
        .ok()?
        .take(SAMPLE)
        .read_to_end(&mut sample)
        .ok()?;
    let text = encoding::glance(&sample)?;
    let language = languages::of_file(&path, text.lines().next().unwrap_or_default());
    Some(Paper {
        prose: languages::is_prose(language, Some(&path)),
        excerpt: excerpt(language, &text, LINES),
        path,
    })
}
