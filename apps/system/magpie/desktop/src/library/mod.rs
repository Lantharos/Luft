mod index;

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use specta::Type;
use walkdir::{DirEntry, WalkDir};

use crate::folder::kinds::Kind;
use crate::folder::{self, Item};
use crate::music::{self, Tags};
use crate::photo::{self, Facts};
use index::Index;

/// Enough to fill a window, so the first ones don't wait for the rest.
const BATCH: usize = 200;
/// Folders that programs fill, not people.
const OTHERS: [&str; 3] = ["node_modules", "__pycache__", "target"];

#[derive(Clone, Copy, PartialEq, Eq, Hash, Deserialize, Serialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Section {
    Pictures,
    Videos,
    Music,
    Documents,
}

/// A picture or film and what it is laid out by.
#[derive(Serialize, Type)]
pub struct Shot {
    #[serde(flatten)]
    item: Item,
    shape: Option<(u32, u32)>,
    /// When it was taken, in milliseconds since 1970.
    at: f64,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Found {
    Shots(Vec<Shot>),
    Songs(Vec<Tags>),
    Files(Vec<Item>),
}

impl Section {
    /// The person's own folder for it.
    pub fn folder(self) -> Option<PathBuf> {
        match self {
            Self::Pictures => dirs::picture_dir(),
            Self::Videos => dirs::video_dir(),
            Self::Music => dirs::audio_dir(),
            Self::Documents => dirs::document_dir(),
        }
        .filter(|folder| folder.is_dir() && dirs::home_dir().as_ref() != Some(folder))
    }

    fn holds(self, kind: Kind) -> bool {
        match self {
            Self::Pictures => matches!(kind, Kind::Image | Kind::Video),
            Self::Videos => kind == Kind::Video,
            Self::Music => kind == Kind::Audio,
            Self::Documents => matches!(kind, Kind::Document | Kind::Font),
        }
    }

    /// Goes through the folder and all those in it, hands out what it finds along the way, and gives
    /// the folders to follow.
    pub fn scan(self, found: impl Fn(Found)) -> Vec<PathBuf> {
        let Some(folder) = self.folder() else {
            return Vec::new();
        };
        let mut folders = BTreeSet::from([folder.clone()]);
        let mut items = Vec::new();
        for entry in WalkDir::new(&folder)
            .into_iter()
            .filter_entry(wanted)
            .flatten()
        {
            if entry.file_type().is_dir() {
                folders.insert(entry.into_path());
            } else if let Some(item) =
                folder::item(entry.path()).filter(|item| self.holds(item.kind))
            {
                items.push(item);
            }
        }
        items.sort_unstable_by_key(|item| std::cmp::Reverse(item.modified));
        match self {
            Self::Pictures | Self::Videos => shots(items, &found),
            Self::Music => songs(items, &found),
            Self::Documents => found(Found::Files(items)),
        }
        folders.into_iter().collect()
    }
}

fn wanted(entry: &DirEntry) -> bool {
    let name = entry.file_name().to_string_lossy();
    entry.depth() == 0 || !(name.starts_with('.') || OTHERS.contains(&name.as_ref()))
}

fn shots(items: Vec<Item>, found: &impl Fn(Found)) {
    let (films, pictures): (Vec<_>, Vec<_>) =
        items.into_iter().partition(|item| item.kind == Kind::Video);
    let shot = |item: Item, facts: Option<Facts>| Shot {
        shape: facts.and_then(|facts| facts.size),
        at: facts
            .and_then(|facts| facts.taken)
            .map_or(item.modified as f64, |taken| taken as f64 * 1000.0),
        item,
    };
    let films = films.into_iter().map(|item| shot(item, None)).collect();
    found(Found::Shots(films));
    let read = |items: &[Item]| {
        items
            .par_iter()
            .map(|item| photo::facts(Path::new(&item.path)))
            .collect()
    };
    Index::open("pictures").go_through(pictures, BATCH, read, |items| {
        let shots = items
            .into_iter()
            .map(|(item, facts)| shot(item, Some(facts)));
        found(Found::Shots(shots.collect()));
    });
}

fn songs(items: Vec<Item>, found: &impl Fn(Found)) {
    let read = |items: &[Item]| {
        let paths: Vec<String> = items.iter().map(|item| item.path.clone()).collect();
        music::read_all(&paths)
    };
    let mut index = Index::open("songs");
    index.keep(|tags: &Tags| tags.art.as_ref().is_none_or(|art| Path::new(art).exists()));
    index.go_through(items, BATCH, read, |items| {
        found(Found::Songs(
            items.into_iter().map(|(_, tags)| tags).collect(),
        ));
    });
}

/// Hands out how long films are, in seconds, this many at a time as they are looked at.
pub fn lengths(
    films: Vec<Item>,
    batch: usize,
    length: impl Fn(&Path) -> Option<f64> + Sync,
    found: impl Fn(Vec<(String, f64)>),
) {
    let read = |items: &[Item]| {
        items
            .par_iter()
            .map(|item| length(Path::new(&item.path)))
            .collect()
    };
    Index::open("films").go_through(films, batch, read, |items| {
        let known = items.into_iter();
        found(
            known
                .filter_map(|(item, length)| Some((item.path, length?)))
                .collect(),
        );
    });
}
