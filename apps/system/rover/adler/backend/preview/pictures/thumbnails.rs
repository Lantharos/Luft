use std::cell::OnceCell;

use adler::{App, Event, State, command};
use luft_app::thumbnails::{Renderer, ThumbnailBatch, ThumbnailSize, Thumbnails};

use super::super::{document, thumbnail_allowed};

/// Thumbnails that are ready.
pub static THUMBNAILS: Event<ThumbnailBatch> = Event::new("thumbnails");

/// Thumbnails for pictures shown larger than in a grid.
pub static PHOTOS: Event<ThumbnailBatch> = Event::new("photos");

/// What makes the thumbnails, once the first is wanted.
#[derive(Default)]
pub struct Thumbnailers {
    small: OnceCell<Thumbnails>,
    large: OnceCell<Thumbnails>,
}

fn thumbnails(app: App, ready: &'static Event<ThumbnailBatch>) -> Thumbnails {
    Thumbnails::with_renderer(
        "com.lantharos.rover",
        Some(Renderer {
            allows: thumbnail_allowed,
            render: document::thumbnail,
        }),
        move |batch| app.emit(ready, batch),
    )
}

/// Makes thumbnails of files, instead of the ones asked for before.
#[command]
pub fn make_thumbnails(app: App, makers: State<Thumbnailers>, paths: Vec<String>) {
    makers
        .small
        .get_or_init(|| thumbnails(app, &THUMBNAILS))
        .request(paths, ThumbnailSize::Large);
}

/// Makes larger thumbnails of pictures, instead of the ones asked for before.
#[command]
pub fn make_photos(app: App, makers: State<Thumbnailers>, paths: Vec<String>) {
    makers
        .large
        .get_or_init(|| thumbnails(app, &PHOTOS))
        .request(paths, ThumbnailSize::XLarge);
}
