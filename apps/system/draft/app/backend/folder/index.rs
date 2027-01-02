//! Every file in a folder, to find one by a few of its letters.

use std::cmp::Reverse;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use adler::{State, command};
use ignore::{WalkBuilder, WalkState};

const MOST: usize = 200_000;
const SHOWN: usize = 80;
/// What a match in the name of a file is worth over one in its folder.
const IN_NAME: i32 = 24;

/// Where a file is from the folder on, with a copy to look through that has no capitals.
struct Known {
    path: String,
    small: String,
    name: usize,
}

#[derive(Default)]
pub struct Index(Mutex<(PathBuf, Arc<Vec<Known>>)>);

/// A part of a name, and whether it is what was searched for.
#[adler::data]
pub struct Bit {
    text: String,
    found: bool,
}

#[adler::data]
pub struct Match {
    path: PathBuf,
    name: Vec<Bit>,
    folder: Vec<Bit>,
}

/// Looks up what files there are, for `find_files`.
#[command]
pub async fn index_files(index: State<Index>, folder: PathBuf) {
    let walked = folder.clone();
    let files = adler::blocking(move || walk(&walked)).await;
    *index.0.lock().unwrap() = (folder, Arc::new(files));
}

#[command]
pub async fn find_files(index: State<Index>, letters: String) -> Vec<Match> {
    let (folder, files) = index.0.lock().unwrap().clone();
    adler::blocking(move || search(&folder, &files, &letters)).await
}

/// Files that Git ignores don’t count.
fn walk(folder: &Path) -> Vec<Known> {
    let files = Mutex::new(Vec::new());
    WalkBuilder::new(folder)
        .hidden(false)
        .filter_entry(|entry| entry.file_name() != ".git")
        .build_parallel()
        .run(|| {
            Box::new(|entry| {
                let Ok(entry) = entry else {
                    return WalkState::Continue;
                };
                let file = entry.file_type().is_some_and(|kind| kind.is_file());
                let Some(path) = entry.path().strip_prefix(folder).ok().filter(|_| file) else {
                    return WalkState::Continue;
                };
                let known = Known::new(path.to_string_lossy().into_owned());
                let mut files = files.lock().unwrap();
                files.push(known);
                if files.len() < MOST {
                    WalkState::Continue
                } else {
                    WalkState::Quit
                }
            })
        });
    files.into_inner().unwrap()
}

impl Known {
    fn new(path: String) -> Self {
        Self {
            small: path.chars().map(small).collect(),
            name: path.rfind('/').map_or(0, |at| at + 1),
            path,
        }
    }
}

/// A letter without its capital, unless that takes up another number of bytes.
fn small(letter: char) -> char {
    let mut lower = letter.to_lowercase();
    match (lower.next(), lower.next()) {
        (Some(one), None) if one.len_utf8() == letter.len_utf8() => one,
        _ => letter,
    }
}

fn search(folder: &Path, files: &[Known], letters: &str) -> Vec<Match> {
    let wanted: Vec<char> = letters
        .chars()
        .filter(|letter| !letter.is_whitespace())
        .map(small)
        .collect();
    let mut found: Vec<(i32, &Known, Vec<usize>)> = files
        .iter()
        .filter_map(|file| {
            let (score, places) = fits(file, &wanted)?;
            Some((score, file, places))
        })
        .collect();
    let order = |(score, file, _): &(i32, &Known, Vec<usize>)| {
        (Reverse(*score), file.path.len(), file.path.clone())
    };
    if found.len() > SHOWN {
        found.select_nth_unstable_by_key(SHOWN, order);
        found.truncate(SHOWN);
    }
    found.sort_by_cached_key(order);
    found
        .into_iter()
        .map(|(_, file, places)| Match {
            path: folder.join(&file.path),
            name: bits(&file.path, file.name..file.path.len(), &places),
            folder: bits(&file.path, 0..file.name.saturating_sub(1), &places),
        })
        .collect()
}

/// Whether a path has all of the letters in this order, how well they fit, and where they are. They
/// fit best next to each other and at the start of words.
fn fits(file: &Known, letters: &[char]) -> Option<(i32, Vec<usize>)> {
    let small = &file.small;
    let mut end = 0;
    for letter in letters {
        end += small[end..].find(*letter)? + letter.len_utf8();
    }
    let in_name = place(small, letters, file.name, small.len());
    let (places, worth) = match in_name {
        Some(places) => (places, IN_NAME),
        None => (place(small, letters, 0, small.len())?, 0),
    };
    let bytes = file.path.as_bytes();
    let mut score = worth;
    let mut before = None;
    for (&at, letter) in places.iter().zip(letters) {
        score += match at.checked_sub(1).map(|before| bytes[before]) {
            None | Some(b'/' | b'_' | b'-' | b'.' | b' ') => 10,
            Some(last) if last.is_ascii_lowercase() && bytes[at].is_ascii_uppercase() => 7,
            _ => 1,
        };
        if let Some(before) = before {
            score += match at - before {
                0 => 6,
                gap => -(gap.min(6) as i32),
            };
        }
        before = Some(at + letter.len_utf8());
    }
    Some((score, places))
}

/// Where the letters are in a part of a path, as close together as they get from the last one back.
fn place(small: &str, letters: &[char], from: usize, to: usize) -> Option<Vec<usize>> {
    let mut end = from;
    for letter in letters {
        end += small[end..to].find(*letter)? + letter.len_utf8();
    }
    let mut places = vec![0; letters.len()];
    for (letter, place) in letters.iter().zip(&mut places).rev() {
        end = from + small[from..end].rfind(*letter)?;
        *place = end;
    }
    Some(places)
}

fn bits(path: &str, range: std::ops::Range<usize>, places: &[usize]) -> Vec<Bit> {
    let mut bits: Vec<Bit> = Vec::new();
    for (at, letter) in path[range.clone()].char_indices() {
        let found = places.contains(&(range.start + at));
        match bits.last_mut() {
            Some(bit) if bit.found == found => bit.text.push(letter),
            _ => bits.push(Bit {
                text: letter.into(),
                found,
            }),
        }
    }
    bits
}

#[cfg(test)]
mod tests {
    use super::*;

    fn first(files: &[&str], letters: &str) -> Option<String> {
        let files: Vec<Known> = files
            .iter()
            .map(|path| Known::new((*path).into()))
            .collect();
        let found = search(Path::new("/kettle"), &files, letters);
        Some(found.first()?.path.to_string_lossy().into_owned())
    }

    #[test]
    fn names_come_before_folders_and_starts_before_middles() {
        let files = ["main/list.rs", "app/domain.ts", "app/main.tsx"];
        assert_eq!(
            first(&files, "main").as_deref(),
            Some("/kettle/app/main.tsx")
        );
        assert_eq!(first(&files, "am").as_deref(), Some("/kettle/app/main.tsx"));
    }

    #[test]
    fn capitals_in_any_alphabet_don_t_matter() {
        let files = ["Notes/Čaj.md"];
        assert!(first(&files, "čaj").is_some());
        assert!(first(&files, "coffee").is_none());
    }
}
