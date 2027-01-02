use gstreamer as gst;
use gstreamer::prelude::*;

/// What people call the formats of sound and pictures.
const NAMES: [(&str, &str); 27] = [
    ("video/x-h264", "H.264"),
    ("video/x-h265", "HEVC"),
    ("video/x-h266", "VVC"),
    ("video/x-av1", "AV1"),
    ("video/x-vp8", "VP8"),
    ("video/x-vp9", "VP9"),
    ("video/x-prores", "ProRes"),
    ("video/x-dnxhd", "DNxHD"),
    ("video/x-theora", "Theora"),
    ("video/x-wmv", "Windows Media Video"),
    ("video/x-divx", "DivX"),
    ("video/x-xvid", "Xvid"),
    ("video/x-flash-video", "Flash Video"),
    ("video/x-h263", "H.263"),
    ("video/mpeg", "MPEG video"),
    ("image/jpeg", "Motion JPEG"),
    ("audio/x-ac3", "Dolby Digital"),
    ("audio/x-eac3", "Dolby Digital Plus"),
    ("audio/x-true-hd", "Dolby TrueHD"),
    ("audio/x-dts", "DTS"),
    ("audio/x-opus", "Opus"),
    ("audio/x-vorbis", "Vorbis"),
    ("audio/x-flac", "FLAC"),
    ("audio/x-alac", "Apple Lossless"),
    ("audio/x-wma", "Windows Media Audio"),
    ("audio/x-ape", "Monkey's Audio"),
    ("audio/mpeg", "MPEG audio"),
];

/// A format that nothing here decodes.
#[derive(Clone, Debug, PartialEq)]
pub struct Missing {
    pub name: String,
    pub picture: bool,
}

/// Reads which decoder a pipeline misses from what it says about it.
pub fn missing(message: &gst::message::Element) -> Option<Missing> {
    let said = message
        .structure()
        .filter(|said| said.name() == "missing-plugin")?;
    let caps = said.get::<gst::Caps>("detail").ok()?;
    let format = caps.structure(0)?;
    let kind = format.name().as_str();
    let name = match (kind, format.get::<i32>("mpegversion")) {
        ("audio/mpeg", Ok(2 | 4)) => "AAC",
        ("audio/mpeg", Ok(1)) => "MP3",
        ("video/mpeg", Ok(2)) => "MPEG-2",
        ("video/mpeg", Ok(4)) => "MPEG-4",
        _ => NAMES
            .iter()
            .find(|(known, _)| *known == kind)
            .map_or(kind, |(_, name)| name),
    };
    Some(Missing {
        name: name.to_owned(),
        picture: !kind.starts_with("audio/"),
    })
}

/// Keeps this app from using a decoder on the graphics card again that something went wrong in, and
/// says whether it was one.
pub fn give_up(source: Option<&gst::Object>) -> bool {
    let broken = source
        .and_then(|source| source.downcast_ref::<gst::Element>()?.factory())
        .filter(|factory| {
            factory
                .metadata(gst::ELEMENT_METADATA_KLASS)
                .is_some_and(|kind| kind.contains("Decoder") && kind.contains("Hardware"))
        });
    if let Some(factory) = &broken {
        factory.set_rank(gst::Rank::NONE);
    }
    broken.is_some()
}

/// Gives up on whichever decoder on the graphics card a pipeline uses.
pub fn give_up_within(pipeline: &gst::Element) -> bool {
    let Some(bin) = pipeline.downcast_ref::<gst::Bin>() else {
        return false;
    };
    let used: Vec<gst::Element> = bin.iterate_recurse().into_iter().flatten().collect();
    used.iter()
        .filter(|element| give_up(Some(element.upcast_ref())))
        .count()
        > 0
}
