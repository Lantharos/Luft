mod document;
mod pages;
pub mod pictures;
mod player;
pub mod text;

use std::cell::RefCell;
use std::path::{Path, PathBuf};

use adler::{App, Builder, Channel, State, Type, command, commands, events};
use gio::{File, prelude::*};
use luft_i18n::t;
use rover_lib::vaults;
use serde::{Deserialize, Serialize};

use super::latest::Latest;
use crate::apps::rover::L10N;
use pictures::{folders, remote, shapes, thumbnails};

const FRAME: &str = "preview";

/// Everything that shows what files look like.
pub fn preview(app: Builder) -> Builder {
    app.commands(commands![
        thumbnails::make_thumbnails,
        thumbnails::make_photos,
        shapes::find_shapes,
        folders::sample_folders,
        folders::count_folders,
        remote::load_pictures,
        remote::forget_pictures,
        text::snippet::snippet,
        text::snippet::forget_snippet,
        open_preview,
        show_page,
        play,
        mute,
        seek,
        close_preview,
    ])
    .events(events![
        thumbnails::THUMBNAILS,
        thumbnails::PHOTOS,
        shapes::SHAPES,
        folders::SAMPLES,
        folders::COUNTED,
    ])
    .setup(|app| {
        app.manage(thumbnails::Thumbnailers::default());
        app.manage(shapes::Shapes::default());
        app.manage(folders::Folders::default());
        app.manage(remote::RemotePictures::default());
        app.manage(text::snippet::Snippets::default());
        app.manage(Preview::default());
        Ok(())
    })
}

#[derive(Clone, Copy, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum PreviewOf {
    Video,
    Audio,
    Pdf,
    Image,
}

/// What the frame named `preview` shows now.
#[derive(Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Shown {
    /// In milliseconds.
    Playback {
        position: u64,
        duration: u64,
        playing: bool,
        muted: bool,
    },
    Page {
        index: usize,
        count: usize,
    },
    Failed,
}

enum Session {
    Player(player::Player),
    Pages(document::Document),
}

/// The file being looked at closely.
#[derive(Default)]
pub struct Preview(RefCell<Option<Session>>);

impl Preview {
    fn with_player(&self, act: impl FnOnce(&player::Player)) {
        if let Some(Session::Player(player)) = &*self.0.borrow() {
            act(player);
        }
    }
}

/// Shows a file in the frame named `preview`, until [`close_preview`] or the next one.
#[command]
pub fn open_preview(
    app: App,
    preview: State<Preview>,
    uri: String,
    of: PreviewOf,
    told: Channel<Shown>,
) -> Result<(), String> {
    preview.0.take();
    let file = File::for_uri(&uri);
    let path = local_file(&file).ok_or_else(|| t!(L10N, "rover-files-invalid-source"))?;
    let session = match of {
        PreviewOf::Video | PreviewOf::Audio => {
            let video = matches!(of, PreviewOf::Video);
            let player = player::Player::open(&file.uri(), video, app, told)
                .map_err(|error| error.to_string())?;
            Session::Player(player)
        }
        PreviewOf::Pdf | PreviewOf::Image => {
            let pdf = matches!(of, PreviewOf::Pdf);
            Session::Pages(document::Document::open(path, pdf, app, told))
        }
    };
    preview.0.replace(Some(session));
    Ok(())
}

#[command]
pub fn show_page(preview: State<Preview>, index: usize) {
    if let Some(Session::Pages(document)) = &*preview.0.borrow() {
        document.page(index);
    }
}

#[command]
pub fn play(preview: State<Preview>, playing: bool) {
    preview.with_player(|player| player.play(playing));
}

#[command]
pub fn mute(preview: State<Preview>, muted: bool) {
    preview.with_player(|player| player.mute(muted));
}

#[command]
pub fn seek(preview: State<Preview>, millis: u64) {
    preview.with_player(|player| player.seek(millis));
}

#[command]
pub fn close_preview(preview: State<Preview>) {
    preview.0.take();
}

fn local_file(file: &File) -> Option<PathBuf> {
    file.path().filter(|path| readable(path))
}

fn thumbnail_allowed(path: &Path) -> bool {
    if !readable(path) {
        return false;
    }
    let ext = pages::extension(path);
    if pages::is_office(&ext) || pages::is_markup(&ext) {
        return path.to_str().is_some_and(|path| {
            !rover_lib::is_cloud(path) && !rover_lib::servers::is_remote(path)
        });
    }
    true
}

fn readable(path: &Path) -> bool {
    path.is_absolute()
        && !vaults::inside_locked(path)
        && rover_lib::chooser_confinement().allows(path)
        && !vaults::is_locked(path, false)
        && path.symlink_metadata().is_ok_and(|meta| meta.is_file())
}
