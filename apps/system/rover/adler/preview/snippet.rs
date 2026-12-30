use gio::{File, glib, prelude::*};
use serde::{Deserialize, Serialize};

use super::{Sender, document, player, text};

const SLOT: &str = "rover.snippet";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum Kind {
    Video,
    Audio,
    Pdf,
    Text,
    Formatted,
    Details,
}

type Request = (String, u32, Kind);

#[derive(Serialize)]
struct Snippet {
    id: u32,
    details: rover_lib::FileDetails,
    dimensions: Option<(i32, i32)>,
    duration: Option<u64>,
    text: Option<text::Text>,
    picture: bool,
}

fn inspect((uri, id, kind): Request) -> Option<(Snippet, Option<adler::Image>)> {
    let file = File::for_uri(&uri);
    let path = file.path()?;
    let meta = path.symlink_metadata().ok()?;
    if !(meta.is_file() || meta.is_dir() || meta.is_symlink())
        || !file.is_native()
        || !rover_lib::chooser_confinement().allows(&path)
        || rover_lib::vaults::inside_locked(&path)
        || rover_lib::vaults::is_locked(&path, meta.is_dir())
    {
        return None;
    }
    let details = rover_lib::file_details(path.to_str()?).ok()?;
    let mut media = player::Media::default();
    let mut text = None;
    if meta.is_file() {
        match kind {
            Kind::Pdf => media.image = document::cover(&path, 360.),
            Kind::Video | Kind::Audio => {
                media = player::probe(&uri, matches!(kind, Kind::Video)).unwrap_or_default();
            }
            Kind::Text | Kind::Formatted => {
                text = text::read(&file, matches!(kind, Kind::Formatted), true)
                    .ok()
                    .flatten();
            }
            Kind::Details => {}
        }
    }
    let snippet = Snippet {
        id,
        details,
        dimensions: media.dimensions,
        duration: media.duration,
        text,
        picture: media.image.is_some(),
    };
    Some((snippet, media.image))
}

pub(super) fn worker(out: Sender) -> impl FnMut(Option<Request>) {
    let mut pending: Option<glib::JoinHandle<()>> = None;
    move |request| {
        if let Some(handle) = pending.take() {
            handle.abort();
            out.frame(SLOT, None);
        }
        let Some(request) = request else { return };
        let out = out.clone();
        pending = Some(
            glib::MainContext::ref_thread_default().spawn_local(async move {
                if let Ok(Some((snippet, frame))) =
                    gio::spawn_blocking(move || inspect(request)).await
                {
                    out.frame(SLOT, frame);
                    out.send(SLOT, &snippet);
                }
            }),
        );
    }
}
