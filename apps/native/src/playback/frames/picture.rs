use adler::video::{
    VideoColors, VideoFormat, VideoMatrix, VideoMemory, VideoPicture, VideoPlanes, VideoTransfer,
    VideoTurn,
};
use gstreamer as gst;
use gstreamer_video::{
    VideoChromaSite, VideoColorMatrix, VideoColorPrimaries, VideoColorRange,
    VideoContentLightLevel, VideoFrame, VideoInfo, VideoInfoDmaDrm, VideoMasteringDisplayInfo,
    VideoTransferFunction, prelude::*, video_frame::Readable,
};

use super::card;

/// How bright HDR gets when a file doesn't say.
const USUAL_NITS: f32 = 1000.0;
const MASTERING_STEPS: f32 = 10_000.0;

const FORMATS: [(gstreamer_video::VideoFormat, VideoFormat); 11] = {
    use gstreamer_video::VideoFormat as Gst;
    const fn flat(shared: [u32; 2], bits: u32) -> VideoFormat {
        VideoFormat {
            shared,
            bits,
            ..VideoFormat::I420
        }
    }
    const fn high(bits: u32) -> VideoFormat {
        VideoFormat {
            bits,
            ..VideoFormat::P010
        }
    }
    [
        (Gst::Nv12, VideoFormat::NV12),
        (Gst::I420, VideoFormat::I420),
        (Gst::P01010le, VideoFormat::P010),
        (Gst::I42010le, VideoFormat::I420_10),
        (Gst::P012Le, high(12)),
        (Gst::P016Le, high(16)),
        (Gst::I42012le, flat([2, 2], 12)),
        (Gst::Y42b, flat([2, 1], 8)),
        (Gst::I42210le, flat([2, 1], 10)),
        (Gst::Y444, flat([1, 1], 8)),
        (Gst::Y44410le, flat([1, 1], 10)),
    ]
};

/// What pictures may come as, best first.
pub fn caps(card: bool) -> gst::Caps {
    let mut caps = gst::Caps::new_empty();
    let all = caps.make_mut();
    if card {
        all.append(
            gst::Caps::builder("video/x-raw")
                .features(["memory:DMABuf"])
                .field("format", "DMA_DRM")
                .build(),
        );
        let paired = ["NV12", "P010_10LE", "P012_LE", "P016_LE"];
        all.append(
            gst::Caps::builder("video/x-raw")
                .features([super::cuda::MEMORY])
                .field("format", gst::List::new(paired))
                .build(),
        );
    }
    let names = FORMATS.map(|(format, _)| format.to_str());
    all.append(
        gst::Caps::builder("video/x-raw")
            .field("format", gst::List::new(names))
            .build(),
    );
    caps
}

/// What a pipeline says about the pictures that follow.
pub struct Looks {
    info: VideoInfo,
    modifier: u64,
    format: VideoFormat,
    colors: VideoColors,
}

impl Looks {
    pub fn of(caps: &gst::CapsRef) -> Option<Self> {
        let (info, modifier) = match VideoInfoDmaDrm::from_caps(caps) {
            Ok(drm) => (drm.to_video_info().ok()?, drm.modifier()),
            Err(_) => (VideoInfo::from_caps(caps).ok()?, 0),
        };
        let (_, format) = FORMATS
            .into_iter()
            .find(|(format, _)| *format == info.format())?;
        Some(Self {
            modifier,
            format,
            colors: colors(&info, caps),
            info,
        })
    }

    /// Wide pixels make it wider, and never lower.
    pub fn shape(&self) -> (u32, u32) {
        let (width, height) = (self.info.width(), self.info.height());
        let (wide, tall) = (self.info.par().numer(), self.info.par().denom());
        let grown = |side: u32, by: i32, of: i32| {
            (f64::from(side) * f64::from(by) / f64::from(of)).round() as u32
        };
        if wide >= tall {
            (grown(width, wide, tall), height)
        } else {
            (width, grown(height, tall, wide))
        }
    }

    pub fn picture(&self, buffer: gst::Buffer, turn: VideoTurn) -> Option<VideoPicture> {
        let par = self.info.par();
        let size = [self.info.width(), self.info.height()];
        let memory = match card::memory(buffer, &self.info, self.modifier, self.format.planes()) {
            Ok(memory) => memory,
            Err(buffer) => {
                let frame = VideoFrame::from_buffer_readable(buffer, &self.info).ok()?;
                VideoMemory::Mapped(Box::new(Mapped(frame)))
            }
        };
        Some(VideoPicture {
            size,
            pixel_aspect: par.numer() as f32 / par.denom() as f32,
            turn,
            format: self.format,
            colors: self.colors,
            memory,
        })
    }
}

struct Mapped(VideoFrame<Readable>);

impl VideoPlanes for Mapped {
    fn plane(&self, index: usize) -> (&[u8], usize) {
        let bytes = self.0.plane_data(index as u32).unwrap_or_default();
        (bytes, self.0.plane_stride()[index] as usize)
    }
}

fn colors(info: &VideoInfo, caps: &gst::CapsRef) -> VideoColors {
    let colorimetry = info.colorimetry();
    let full_range = colorimetry.range() == VideoColorRange::Range0_255;
    let site = info.chroma_site();
    let cosited = if site.is_empty() {
        [!full_range, false]
    } else {
        [VideoChromaSite::H_COSITED, VideoChromaSite::V_COSITED].map(|axis| site.contains(axis))
    };
    VideoColors {
        matrix: match colorimetry.matrix() {
            VideoColorMatrix::Bt601 | VideoColorMatrix::Fcc => VideoMatrix::Bt601,
            VideoColorMatrix::Bt2020 => VideoMatrix::Bt2020,
            _ => VideoMatrix::Bt709,
        },
        full_range,
        wide: colorimetry.primaries() == VideoColorPrimaries::Bt2020,
        transfer: match colorimetry.transfer() {
            VideoTransferFunction::Smpte2084 => VideoTransfer::Pq(brightest(caps)),
            VideoTransferFunction::AribStdB67 => VideoTransfer::Hlg,
            _ => VideoTransfer::Standard,
        },
        cosited,
    }
}

fn brightest(caps: &gst::CapsRef) -> f32 {
    let content = VideoContentLightLevel::from_caps(caps)
        .map_or(0.0, |level| f32::from(level.max_content_light_level()));
    let mastered = VideoMasteringDisplayInfo::from_caps(caps).map_or(0.0, |display| {
        display.max_display_mastering_luminance() as f32 / MASTERING_STEPS
    });
    [content, mastered]
        .into_iter()
        .find(|&nits| nits > 0.0)
        .unwrap_or(USUAL_NITS)
}

/// Reads how a file says it lies, such as `flip-rotate-90`, which turns before it mirrors.
pub fn turn_of(orientation: &str) -> VideoTurn {
    let (mirrored, turned) = match orientation.strip_prefix("flip-") {
        Some(turned) => (true, turned),
        None => (false, orientation),
    };
    let quarters = match turned {
        "rotate-90" => 1,
        "rotate-180" => 2,
        "rotate-270" => 3,
        _ => 0,
    };
    VideoTurn {
        quarters: if mirrored {
            (4 - quarters) % 4
        } else {
            quarters
        },
        mirrored,
    }
}
