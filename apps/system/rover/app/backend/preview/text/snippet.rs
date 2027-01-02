use std::cell::Cell;

use adler::{App, Image, State, Type, command};
use gio::{File, prelude::*};
use rover_lib::{FileDetails, vaults};
use serde::{Deserialize, Serialize};

use super::super::{document, player};
use super::Text;

const FRAME: &str = "snippet";

#[derive(Clone, Copy, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum SnippetOf {
    Video,
    Audio,
    Pdf,
    Text,
    Formatted,
    Details,
}

/// A first look at a file.
#[derive(Serialize, Type)]
pub struct Snippet {
    details: FileDetails,
    dimensions: Option<(i32, i32)>,
    /// In milliseconds.
    duration: Option<u64>,
    text: Option<Text>,
    /// Whether the frame named `snippet` shows it.
    picture: bool,
}

/// Counts the snippets asked for, as only the last one is wanted.
#[derive(Default)]
pub struct Snippets(Cell<u32>);

impl Snippets {
    fn next(&self) -> u32 {
        self.0.update(|asked| asked.wrapping_add(1));
        self.0.get()
    }
}

fn look(uri: &str, of: SnippetOf) -> Option<(Snippet, Option<Image>)> {
    let file = File::for_uri(uri);
    let path = file.path()?;
    let meta = path.symlink_metadata().ok()?;
    if !(meta.is_file() || meta.is_dir() || meta.is_symlink())
        || !file.is_native()
        || !rover_lib::chooser_confinement().allows(&path)
        || vaults::inside_locked(&path)
        || vaults::is_locked(&path, meta.is_dir())
    {
        return None;
    }
    let details = rover_lib::file_details(path.to_str()?).ok()?;
    let mut media = player::Media::default();
    let mut text = None;
    if meta.is_file() {
        match of {
            SnippetOf::Pdf => media.image = document::cover(&path, 360.),
            SnippetOf::Video | SnippetOf::Audio => {
                media = player::probe(uri, matches!(of, SnippetOf::Video)).unwrap_or_default();
            }
            SnippetOf::Text | SnippetOf::Formatted => {
                text = super::read(&file, matches!(of, SnippetOf::Formatted), true)
                    .ok()
                    .flatten();
            }
            SnippetOf::Details => {}
        }
    }
    let snippet = Snippet {
        details,
        dimensions: media.dimensions,
        duration: media.duration,
        text,
        picture: media.image.is_some(),
    };
    Some((snippet, media.image))
}

/// Takes a first look at a file. Nothing when there is nothing to see, or another one was asked for
/// meanwhile.
#[command]
pub async fn snippet(
    app: App,
    snippets: State<Snippets>,
    uri: String,
    of: SnippetOf,
) -> Option<Snippet> {
    let asked = snippets.next();
    let (snippet, frame) = adler::blocking(move || look(&uri, of)).await?;
    if snippets.0.get() != asked {
        return None;
    }
    app.frame(FRAME, frame);
    Some(snippet)
}

#[command]
pub fn forget_snippet(app: App, snippets: State<Snippets>) {
    snippets.next();
    app.frame(FRAME, None);
}
