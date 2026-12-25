use std::iter;

const TEMPORARY: u8 = 0x01;
const FIRST_RESTART: u8 = 0xD0;
const LAST_RESTART: u8 = 0xD7;
const END_OF_IMAGE: u8 = 0xD9;
const START_OF_SCAN: u8 = 0xDA;
const FIRST_APPLICATION: u8 = 0xE0;
const EXIF: u8 = 0xE1;
const PROFILE: u8 = 0xE2;
const ADOBE: u8 = 0xEE;
const LAST_APPLICATION: u8 = 0xEF;
const COMMENT: u8 = 0xFE;
const FRAMES: [u8; 3] = [0xC0, 0xC1, 0xC2];
const EXIF_PREFIX: &[u8] = b"Exif\0\0";
const PROFILE_PREFIX: &[u8] = b"ICC_PROFILE\0";
const PROFILE_COUNT: usize = 2;
const HEADER: usize = 4;
const COMPONENTS: usize = 9;

fn marker_at(bytes: &[u8], ends: impl Fn(u8) -> bool) -> Option<usize> {
    bytes
        .windows(2)
        .position(|pair| pair[0] == 0xFF && !matches!(pair[1], 0x00 | 0xFF) && ends(pair[1]))
}

fn segments(bytes: &[u8]) -> impl Iterator<Item = (u8, &[u8])> {
    let mut rest = bytes;
    iter::from_fn(move || {
        let segment = &rest[marker_at(rest, |_| true)?..];
        let marker = segment[1];
        let header = match marker {
            TEMPORARY | FIRST_RESTART..=END_OF_IMAGE => 2,
            _ => 2 + usize::from(u16::from_be_bytes([*segment.get(2)?, *segment.get(3)?])),
        };
        let entropy = if marker == START_OF_SCAN {
            let scan = segment.get(header..)?;
            marker_at(scan, |next| !(FIRST_RESTART..=LAST_RESTART).contains(&next))
                .unwrap_or(scan.len())
        } else {
            0
        };
        let (segment, after) = segment.split_at_checked(header + entropy)?;
        rest = if marker == END_OF_IMAGE { &[] } else { after };
        Some((marker, segment))
    })
}

pub fn exif(bytes: &[u8]) -> Option<&[u8]> {
    segments(bytes)
        .take_while(|(marker, _)| *marker != START_OF_SCAN)
        .filter(|(marker, _)| *marker == EXIF)
        .find_map(|(_, segment)| segment.get(HEADER..)?.strip_prefix(EXIF_PREFIX))
}

pub fn profile(bytes: &[u8]) -> Option<Vec<u8>> {
    let mut parts: Vec<&[u8]> = segments(bytes)
        .take_while(|(marker, _)| *marker != START_OF_SCAN)
        .filter(|(marker, _)| *marker == PROFILE)
        .filter_map(|(_, segment)| segment.get(HEADER..)?.strip_prefix(PROFILE_PREFIX))
        .collect();
    parts.sort_by_key(|part| part.first().copied());
    let profile: Vec<u8> = parts
        .into_iter()
        .filter_map(|part| part.get(PROFILE_COUNT..))
        .flatten()
        .copied()
        .collect();
    (!profile.is_empty()).then_some(profile)
}

pub fn components(bytes: &[u8]) -> Option<u8> {
    segments(bytes)
        .find(|(marker, _)| FRAMES.contains(marker))
        .and_then(|(_, segment)| segment.get(COMPONENTS).copied())
}

pub fn without_metadata(bytes: &[u8]) -> Vec<u8> {
    let shows = |marker: u8, segment: &[u8]| match marker {
        FIRST_APPLICATION | ADOBE => true,
        PROFILE => segment
            .get(HEADER..)
            .is_some_and(|content| content.starts_with(PROFILE_PREFIX)),
        COMMENT | EXIF..=LAST_APPLICATION => false,
        _ => true,
    };
    let mut kept = Vec::with_capacity(bytes.len());
    for (marker, segment) in segments(bytes) {
        if shows(marker, segment) {
            kept.extend_from_slice(segment);
        }
    }
    kept
}
