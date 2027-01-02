mod spectrum;
mod tap;

use gstreamer as gst;
use gstreamer::prelude::*;

pub use spectrum::Spectrum;
pub use tap::Tap;

/// Sound as this machine's own floats.
pub fn caps() -> gst::Caps {
    gst::Caps::builder("audio/x-raw")
        .field(
            "format",
            if cfg!(target_endian = "little") {
                "F32LE"
            } else {
                "F32BE"
            },
        )
        .field("layout", "interleaved")
        .build()
}

/// What sound goes through on its way out. It keeps its pitch at any speed, and can be listened to.
pub fn filter(tap: &Tap) -> Result<gst::Element, gst::glib::BoolError> {
    let convert = gst::ElementFactory::make("audioconvert").build()?;
    let format = gst::ElementFactory::make("capsfilter")
        .property("caps", caps())
        .build()?;
    let stretch = gst::ElementFactory::make("scaletempo").build()?;
    let bin = gst::Bin::new();
    bin.add_many([&convert, &format, &stretch])?;
    gst::Element::link_many([&convert, &format, &stretch])?;
    for (element, name) in [(&convert, "sink"), (&stretch, "src")] {
        let pad = element.static_pad(name).expect("filters have both pads");
        if name == "src" {
            tap.follow(&pad);
        }
        bin.add_pad(&gst::GhostPad::with_target(&pad)?)?;
    }
    Ok(bin.upcast())
}
