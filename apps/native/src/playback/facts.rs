use std::path::Path;

use gstreamer as gst;
use gstreamer::ClockTime;
use gstreamer_pbutils::Discoverer;

const PATIENCE: ClockTime = ClockTime::from_seconds(3);

/// What a video says about itself before it plays.
pub struct Facts {
    /// In seconds.
    pub length: Option<f64>,
    /// The shape it is meant to be seen in.
    pub size: Option<(u32, u32)>,
}

pub fn facts(path: &Path) -> Option<Facts> {
    gst::init().ok()?;
    let uri = gst::glib::filename_to_uri(path, None).ok()?;
    let info = Discoverer::new(PATIENCE).ok()?.discover_uri(&uri).ok()?;
    let turned = info
        .tags()
        .and_then(|tags| {
            tags.get::<gst::tags::ImageOrientation>().map(|turn| {
                matches!(
                    turn.get(),
                    "rotate-90" | "rotate-270" | "flip-rotate-90" | "flip-rotate-270"
                )
            })
        })
        .unwrap_or_default();
    let size = info.video_streams().first().map(|video| {
        let pixel = video.par();
        let width = video.width() * pixel.numer() as u32 / pixel.denom() as u32;
        match turned {
            true => (video.height(), width),
            false => (width, video.height()),
        }
    });
    Some(Facts {
        length: info
            .duration()
            .filter(|length| !length.is_zero())
            .map(|length| length.seconds_f64()),
        size,
    })
}
