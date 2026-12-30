mod document;
mod folders;
mod pages;
mod pictures;
mod player;
mod snippet;
mod syntax;
pub(super) mod text;

use crate::Sender;
use gio::{File, prelude::*};
use luft_app::thumbnails::{Renderer, ThumbnailSize, Thumbnails};
use serde::Deserialize;

const FRAME: &str = "rover.preview";

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Request {
    Folders {
        paths: Vec<String>,
    },
    Counts {
        paths: Vec<String>,
    },
    Thumbnails {
        paths: Vec<String>,
    },
    Pictures {
        id: u32,
        urls: Vec<String>,
    },
    Open {
        uri: String,
        id: u32,
        kind: Kind,
    },
    Page {
        index: usize,
    },
    Play {
        playing: bool,
    },
    Mute {
        muted: bool,
    },
    Seek {
        millis: u64,
    },
    Snippet {
        uri: String,
        id: u32,
        kind: snippet::Kind,
    },
    ClearSnippet,
    Close,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Kind {
    Video,
    Audio,
    Pdf,
    Image,
}

enum Preview {
    Player(player::Player),
    Pages(document::Document),
}

pub fn worker(out: Sender) -> impl FnMut(&str) {
    let mut thumbnails = None;
    let mut folders = folders::worker(out.clone(), "preview.folder", folders::samples);
    let mut counts = folders::worker(out.clone(), "preview.count", folders::count);
    let mut session = None;
    let mut pictures = None;
    let mut snippet = snippet::worker(out.clone());
    move |json| {
        let Ok(request) = serde_json::from_str::<Request>(json) else {
            return;
        };
        match request {
            Request::Folders { paths } => folders(paths),
            Request::Counts { paths } => counts(paths),
            Request::Thumbnails { paths } => {
                let worker = thumbnails.get_or_insert_with(|| {
                    let out = out.clone();
                    Thumbnails::with_renderer(
                        "com.lantharos.rover",
                        Some(Renderer {
                            allows: thumbnail_allowed,
                            render: document::thumbnail,
                        }),
                        move |batch| out.send("preview.thumbnails", &batch),
                    )
                });
                worker.request(paths, ThumbnailSize::Large);
            }
            Request::Pictures { id, urls } => {
                drop(pictures.take());
                if !urls.is_empty() {
                    pictures = pictures::Pictures::load(out.clone(), id, urls);
                }
            }
            Request::Open { uri, id, kind } => {
                drop(session.take());
                let file = File::for_uri(&uri);
                let Some(path) = local_file(&file) else {
                    out.send("preview.error", &id);
                    return;
                };
                session = match kind {
                    Kind::Video | Kind::Audio => {
                        match player::Player::open(
                            file.uri().as_str(),
                            matches!(kind, Kind::Video),
                            id,
                            out.clone(),
                        ) {
                            Ok(player) => Some(Preview::Player(player)),
                            Err(error) => {
                                eprintln!("rover: {error}");
                                out.send("preview.error", &id);
                                None
                            }
                        }
                    }
                    Kind::Pdf | Kind::Image => Some(Preview::Pages(document::Document::open(
                        path,
                        matches!(kind, Kind::Pdf),
                        id,
                        out.clone(),
                    ))),
                };
            }
            Request::Snippet { uri, id, kind } => snippet(Some((uri, id, kind))),
            Request::ClearSnippet => snippet(None),
            Request::Close => drop(session.take()),
            Request::Page { index } => {
                if let Some(Preview::Pages(document)) = &session {
                    document.page(index);
                }
            }
            action => {
                if let Some(Preview::Player(player)) = &session {
                    player.control(action);
                }
            }
        }
    }
}

fn local_file(file: &File) -> Option<std::path::PathBuf> {
    file.path().filter(|p| file.is_native() && readable(p))
}

fn thumbnail_allowed(path: &std::path::Path) -> bool {
    if !readable(path) {
        return false;
    }
    let ext = pages::extension(path);
    if pages::is_office(&ext) || pages::is_markup(&ext) {
        return path
            .to_str()
            .is_some_and(|p| !rover_lib::is_cloud(p) && !rover_lib::servers::is_remote(p));
    }
    true
}

fn readable(path: &std::path::Path) -> bool {
    path.is_absolute()
        && !rover_lib::vaults::inside_locked(path)
        && rover_lib::chooser_confinement().allows(path)
        && !rover_lib::vaults::is_locked(path, false)
        && path.symlink_metadata().is_ok_and(|m| m.is_file())
}
