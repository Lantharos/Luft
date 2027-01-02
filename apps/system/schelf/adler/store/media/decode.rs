use std::io::{Write, stdout};
use std::path::Path;

use crate::video::{caps, pixels};
use gstreamer::{self as gst, ClockTime, MessageView, SeekFlags, SeekType, State, prelude::*};
use gstreamer_app::{AppSink, AppSinkCallbacks};

/// The argument that makes this program decode a video and nothing else.
pub const MODE: &str = "--decode-clip";
pub const WIDEST: i32 = 1280;
pub const TALLEST: i32 = 1280;

const PLUGINS: &str = "/usr/lib64/gstreamer-1.0";
/// The only parts of GStreamer a video from the store gets to talk to.
const NEEDED: [&str; 6] = [
    "coreelements",
    "app",
    "matroska",
    "vpx",
    "dav1d",
    "videoconvertscale",
];

/// Writes the frames of a video to standard output as they're due, each after
/// its width and height, and starts over at the end.
pub fn run(file: &Path) -> Result<(), adler::shell::Error> {
    unsafe { std::env::set_var("GST_PLUGIN_SYSTEM_PATH_1_0", "") };
    gst::init()?;
    for plugin in NEEDED {
        gst::Plugin::load_file(format!("{PLUGINS}/libgst{plugin}.so"))?;
    }
    let pipeline = gst::Pipeline::new();
    let source = gst::ElementFactory::make("filesrc")
        .property("location", file)
        .build()?;
    let container = gst::ElementFactory::make("matroskademux").build()?;
    let convert = gst::ElementFactory::make("videoconvertscale").build()?;
    let sink = sink();
    pipeline.add_many([&source, &container, &convert, sink.upcast_ref()])?;
    source.link(&container)?;
    convert.link(&sink)?;
    let inside = pipeline.downgrade();
    container.connect_pad_added(move |_, pad| {
        if let Some(pipeline) = inside.upgrade() {
            let _ = decode(&pipeline, pad, &convert);
        }
    });

    pipeline.set_state(State::Paused)?;
    let bus = pipeline.bus().expect("a pipeline has a bus");
    let mut started = false;
    for message in bus.iter_timed(ClockTime::NONE) {
        match message.view() {
            MessageView::AsyncDone(_) if !started => {
                started = true;
                rewind(&pipeline, SeekFlags::FLUSH)?;
                pipeline.set_state(State::Playing)?;
            }
            MessageView::SegmentDone(_) => rewind(&pipeline, SeekFlags::empty())?,
            MessageView::Eos(_) => break,
            MessageView::Error(error) => return Err(error.error().into()),
            _ => {}
        }
    }
    Ok(())
}

/// Goes back to the beginning, to be told at the end instead of running out.
fn rewind(pipeline: &gst::Pipeline, how: SeekFlags) -> Result<(), gst::glib::BoolError> {
    pipeline.seek(
        1.0,
        how | SeekFlags::SEGMENT,
        SeekType::Set,
        ClockTime::ZERO,
        SeekType::None,
        ClockTime::NONE,
    )
}

fn decode(
    pipeline: &gst::Pipeline,
    pad: &gst::Pad,
    convert: &gst::Element,
) -> Result<(), adler::shell::Error> {
    let stream = pad.current_caps().ok_or("a stream without a format")?;
    let decoder = match stream.structure(0).map(|format| format.name().as_str()) {
        Some("video/x-vp8") => "vp8dec",
        Some("video/x-vp9") => "vp9dec",
        Some("video/x-av1") => "dav1ddec",
        _ => return Ok(()),
    };
    let decoder = gst::ElementFactory::make(decoder).build()?;
    pipeline.add(&decoder)?;
    decoder.link(convert)?;
    decoder.sync_state_with_parent()?;
    pad.link(
        &decoder
            .static_pad("sink")
            .ok_or("a decoder without a way in")?,
    )?;
    Ok(())
}

fn sink() -> AppSink {
    AppSink::builder()
        .caps(&caps(WIDEST, TALLEST))
        .sync(true)
        .qos(true)
        .max_buffers(1)
        .enable_last_sample(false)
        .callbacks(
            AppSinkCallbacks::builder()
                .new_sample(|sink| {
                    let sample = sink.pull_sample().map_err(|_| gst::FlowError::Eos)?;
                    let written = pixels(&sample, |width, height, pixels| {
                        let size = [width.to_ne_bytes(), height.to_ne_bytes()];
                        let mut out = stdout().lock();
                        out.write_all(size.as_flattened())?;
                        out.write_all(&pixels)?;
                        out.flush()
                    })?;
                    written.map_err(|_| gst::FlowError::Error)?;
                    Ok(gst::FlowSuccess::Ok)
                })
                .build(),
        )
        .build()
}
