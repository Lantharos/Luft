use std::borrow::Cow;

use gstreamer as gst;
use gstreamer_video::{VideoFrameRef, VideoInfo, prelude::*};

/// Frames in the colours the interface draws, no larger than this.
pub fn caps(width: i32, height: i32) -> gst::Caps {
    gst::Caps::builder("video/x-raw")
        .field("format", "RGBA")
        .field("pixel-aspect-ratio", gst::Fraction::new(1, 1))
        .field("width", gst::IntRange::<i32>::new(1, width))
        .field("height", gst::IntRange::<i32>::new(1, height))
        .build()
}

/// Hands over a frame's width, height and pixels.
pub fn pixels<T>(
    sample: &gst::Sample,
    take: impl FnOnce(u32, u32, Cow<[u8]>) -> T,
) -> Result<T, gst::FlowError> {
    let error = gst::FlowError::Error;
    let info = VideoInfo::from_caps(sample.caps().ok_or(error)?).map_err(|_| error)?;
    let view = VideoFrameRef::from_buffer_ref_readable(sample.buffer().ok_or(error)?, &info)
        .map_err(|_| error)?;
    let (width, height) = (view.width(), view.height());
    let row = width as usize * 4;
    let stride = usize::try_from(view.plane_stride()[0]).map_err(|_| error)?;
    let data = view.plane_data(0).map_err(|_| error)?;
    let packed = if stride == row {
        Cow::Borrowed(&data[..row * height as usize])
    } else {
        let lines = data.chunks(stride).take(height as usize);
        Cow::Owned(lines.flat_map(|line| &line[..row]).copied().collect())
    };
    Ok(take(width, height, packed))
}

pub fn image(sample: gst::Sample) -> Result<adler::shell::Image, gst::FlowError> {
    pixels(&sample, |width, height, pixels| {
        adler::shell::Image::from_premultiplied_arc(width, height, pixels.into())
    })
}
