use super::Details;

const RIFF_HEADER: usize = 12;
const CHUNK_HEADER: usize = 8;
const EXTENDED: &[u8; 4] = b"VP8X";
const EXTENDED_BYTES: usize = 10;
const HAS_EXIF: u8 = 0b1000;
const HAS_XMP: u8 = 0b0100;

fn chunk(out: &mut Vec<u8>, name: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(name);
    out.extend_from_slice(&(data.len() as u32).to_le_bytes());
    out.extend_from_slice(data);
    if !data.len().is_multiple_of(2) {
        out.push(0);
    }
}

/// Adds `details` to a WebP picture that has none.
pub fn describe(webp: &[u8], width: u32, height: u32, details: &Details) -> Vec<u8> {
    let mut chunks = &webp[RIFF_HEADER..];
    let mut header = [0; EXTENDED_BYTES];
    if chunks.starts_with(EXTENDED) {
        header[0] = chunks[CHUNK_HEADER];
        chunks = &chunks[CHUNK_HEADER + EXTENDED_BYTES..];
    }
    header[4..7].copy_from_slice(&(width - 1).to_le_bytes()[..3]);
    header[7..].copy_from_slice(&(height - 1).to_le_bytes()[..3]);

    let mut after = Vec::new();
    if let Some(exif) = &details.exif {
        header[0] |= HAS_EXIF;
        chunk(&mut after, b"EXIF", exif);
    }
    if let Some(xmp) = &details.xmp {
        header[0] |= HAS_XMP;
        chunk(&mut after, b"XMP ", xmp.as_bytes());
    }
    let mut body = Vec::with_capacity(webp.len() + after.len() + 32);
    body.extend_from_slice(b"WEBP");
    chunk(&mut body, EXTENDED, &header);
    body.extend_from_slice(chunks);
    body.append(&mut after);

    let mut out = Vec::with_capacity(body.len() + CHUNK_HEADER);
    chunk(&mut out, b"RIFF", &body);
    out
}
