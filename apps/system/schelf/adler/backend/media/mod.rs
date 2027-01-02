mod cache;
mod clip;
mod decode;
mod hue;

use std::cell::RefCell;
use std::path::{Path, PathBuf};

use adler::{App, State, Topic, Type, blocking, command};
use serde::Serialize;
use tokio::sync::Semaphore;

use clip::Clips;

const AT_ONCE: usize = 4;
const HOSTS: [&str; 5] = [
    "dl.schelf.store",
    "schelf.store",
    "flathub.org",
    "dl.flathub.org",
    "images.schelf.store",
];

/// The address of the video that plays, from its first frame on.
pub static CLIP: Topic<Option<String>> = Topic::new("clip").from_setup();

pub struct Media {
    clips: RefCell<Clips>,
    turns: Semaphore,
}

/// Decodes a video for the Schelf that started this one, when that's all it's for.
pub fn decoding() -> Option<adler::Result> {
    let mut arguments = std::env::args_os().skip(1);
    let file = (arguments.next()? == decode::MODE).then(|| arguments.next())??;
    Some(decode::run(Path::new(&file)))
}

pub fn start(app: &App) {
    app.send(&CLIP, &None);
    app.manage(Media {
        clips: RefCell::new(Clips::new(app.clone())),
        turns: Semaphore::new(AT_ONCE),
    });
}

/// Whether an address is on one of the hosts the stores keep their pictures on.
fn known(url: &str) -> bool {
    let host = url
        .strip_prefix("https://")
        .and_then(|rest| rest.split('/').next());
    host.is_some_and(|host| HOSTS.contains(&host))
}

impl Media {
    async fn work<T: Send + 'static>(
        &self,
        work: impl FnOnce() -> Option<T> + Send + 'static,
    ) -> Option<T> {
        let _turn = self.turns.acquire().await.ok()?;
        blocking(work).await
    }
}

/// A picture that was downloaded.
#[derive(Serialize, Type)]
pub struct Picture {
    path: PathBuf,
    /// Its width and height.
    size: Option<[u32; 2]>,
}

/// Downloads a picture of the store, or finds it where it was kept.
#[command]
pub async fn picture(media: State<Media>, url: String) -> Option<Picture> {
    if !known(&url) {
        return None;
    }
    media
        .work(move || {
            let path = cache::fetch(&url)?;
            let size = luft_app::thumbnails::dimensions(&path);
            Some(Picture { path, size })
        })
        .await
}

/// The hue an icon is mostly painted in, or nothing for one that's black, white or grey.
#[command]
pub async fn tint(media: State<Media>, icon: String) -> Option<f32> {
    let local = icon.starts_with('/');
    if !local && !known(&icon) {
        return None;
    }
    media
        .work(move || {
            let path = if local {
                PathBuf::from(icon)
            } else {
                cache::fetch(&icon)?
            };
            hue::of(&path)
        })
        .await
}

/// Plays one of the store's videos instead of the one that's on, or none.
#[command]
pub fn play_clip(media: State<Media>, url: Option<String>) {
    media.clips.borrow_mut().play(url.filter(|url| known(url)));
}
