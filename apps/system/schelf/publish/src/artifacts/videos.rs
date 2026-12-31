/// A WebM and how long it plays.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Video {
    pub width: u64,
    pub height: u64,
    pub seconds: f64,
}

const EBML: u64 = 0x1a45_dfa3;
const DOC_TYPE: u64 = 0x4282;
const SEGMENT: u64 = 0x1853_8067;
const INFO: u64 = 0x1549_a966;
const TIMESTAMP_SCALE: u64 = 0x2a_d7b1;
const DURATION: u64 = 0x4489;
const TRACKS: u64 = 0x1654_ae6b;
const TRACK: u64 = 0xae;
const CODEC: u64 = 0x86;
const PICTURE: u64 = 0xe0;
const WIDTH: u64 = 0xb0;
const HEIGHT: u64 = 0xba;
const CLUSTER: u64 = 0x1f43_b675;

const PARENTS: [u64; 6] = [EBML, SEGMENT, INFO, TRACKS, TRACK, PICTURE];
const CODECS: [&[u8]; 3] = [b"V_VP8", b"V_VP9", b"V_AV1"];
const NANOSECONDS: f64 = 1e9;

fn whole(bytes: &[u8]) -> u64 {
    bytes
        .iter()
        .fold(0, |value, byte| (value << 8) | u64::from(*byte))
}

fn text(bytes: &[u8]) -> &[u8] {
    let end = bytes.iter().rposition(|byte| *byte != 0);
    &bytes[..end.map_or(0, |last| last + 1)]
}

fn number(bytes: &[u8]) -> Option<(u64, usize)> {
    let length = bytes.first()?.leading_zeros() as usize + 1;
    (length <= 8).then_some(())?;
    Some((whole(bytes.get(..length)?), length))
}

#[derive(Default)]
struct Header {
    webm: bool,
    video: bool,
    width: u64,
    height: u64,
    duration: f64,
    scale: Option<u64>,
}

impl Header {
    /// Reads elements up to the first frames, and says whether there may be more.
    fn read(&mut self, mut bytes: &[u8]) -> Option<()> {
        while !bytes.is_empty() {
            let (id, after) = number(bytes)?;
            if id == CLUSTER {
                return None;
            }
            bytes = &bytes[after..];
            let (size, after) = number(bytes)?;
            bytes = &bytes[after..];
            let most = (1 << (7 * after)) - 1;
            let size = match size & most {
                size if size == most => bytes.len(),
                size => usize::try_from(size).map_or(bytes.len(), |size| size.min(bytes.len())),
            };
            let (data, rest) = bytes.split_at(size);
            self.take(id, data)?;
            bytes = rest;
        }
        Some(())
    }

    fn take(&mut self, id: u64, data: &[u8]) -> Option<()> {
        match id {
            _ if PARENTS.contains(&id) => self.read(data)?,
            DOC_TYPE => self.webm = text(data) == b"webm",
            CODEC => self.video |= CODECS.contains(&text(data)),
            WIDTH => self.width = whole(data),
            HEIGHT => self.height = whole(data),
            TIMESTAMP_SCALE => self.scale = Some(whole(data)),
            DURATION => {
                self.duration = match *data {
                    [a, b, c, d] => f32::from_be_bytes([a, b, c, d]).into(),
                    [a, b, c, d, e, f, g, h] => f64::from_be_bytes([a, b, c, d, e, f, g, h]),
                    _ => 0.0,
                }
            }
            _ => {}
        }
        Some(())
    }
}

/// Reads what a WebM says about itself before its first frame.
pub fn sniff_video(bytes: &[u8]) -> Option<Video> {
    bytes.starts_with(&[0x1a, 0x45, 0xdf, 0xa3]).then_some(())?;
    let mut header = Header::default();
    header.read(bytes);
    let Header {
        width,
        height,
        duration,
        scale,
        ..
    } = header;
    (header.webm && header.video && width > 0 && height > 0).then(|| Video {
        width,
        height,
        seconds: duration * scale.unwrap_or(1_000_000) as f64 / NANOSECONDS,
    })
}
