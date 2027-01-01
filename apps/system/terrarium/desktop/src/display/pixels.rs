//! Screens QEMU copies over the connection rather than sharing, kept in
//! memory of our own that the window reads without another copy.

use std::fs::File;
use std::io;
use std::os::fd::OwnedFd;

use memmap2::MmapMut;
use rustix::fs::{MemfdFlags, ftruncate, memfd_create};

use super::qemu::Rect;

const BYTES_PER_PIXEL: usize = 4;

const fn fourcc(code: &[u8; 4]) -> u32 {
    u32::from_le_bytes(*code)
}

/// The DRM fourcc of a pixman format QEMU names, without alpha: a machine's
/// screen is always opaque, whatever its guest leaves in the alpha byte.
pub fn drm_format(pixman: u32) -> Option<u32> {
    match pixman {
        0x2002_8888 | 0x2002_0888 => Some(fourcc(b"XR24")),
        0x2003_8888 | 0x2003_0888 => Some(fourcc(b"XB24")),
        0x2008_8888 | 0x2008_0888 => Some(fourcc(b"BX24")),
        _ => None,
    }
}

/// The same DRM fourcc with its alpha byte ignored.
pub fn opaque(format: u32) -> u32 {
    match format.to_le_bytes() {
        [b'A', b'R', b'2', b'4'] => fourcc(b"XR24"),
        [b'A', b'B', b'2', b'4'] => fourcc(b"XB24"),
        [b'B', b'A', b'2', b'4'] => fourcc(b"BX24"),
        [b'R', b'A', b'2', b'4'] => fourcc(b"RX24"),
        _ => format,
    }
}

pub struct Canvas {
    file: File,
    map: MmapMut,
    width: u32,
    height: u32,
    stride: usize,
}

impl Canvas {
    pub fn new(width: u32, height: u32) -> io::Result<Self> {
        let stride = width as usize * BYTES_PER_PIXEL;
        let file = File::from(memfd_create("terrarium-screen", MemfdFlags::CLOEXEC)?);
        ftruncate(&file, (stride * height as usize) as u64)?;
        let map = unsafe { MmapMut::map_mut(&file)? };
        Ok(Self {
            file,
            map,
            width,
            height,
            stride,
        })
    }

    pub fn fits(&self, width: u32, height: u32) -> bool {
        self.width == width && self.height == height
    }

    /// The memory it's drawn in, whose rows are `stride` bytes apart.
    pub fn memory(&self) -> io::Result<OwnedFd> {
        Ok(self.file.try_clone()?.into())
    }

    pub fn stride(&self) -> u32 {
        self.stride as u32
    }

    /// Copies `rect` from rows `stride` bytes apart, clipped to the canvas.
    pub fn draw(&mut self, rect: Rect, stride: u32, data: &[u8]) {
        let x = rect.x.clamp(0, self.width as i32) as usize;
        let y = rect.y.clamp(0, self.height as i32) as usize;
        let width = (rect.width.max(0) as usize).min(self.width as usize - x);
        let height = (rect.height.max(0) as usize).min(self.height as usize - y);
        let row = width * BYTES_PER_PIXEL;
        for line in 0..height {
            let from = line * stride as usize;
            let Some(source) = data.get(from..from + row) else {
                return;
            };
            let to = (y + line) * self.stride + x * BYTES_PER_PIXEL;
            self.map[to..to + row].copy_from_slice(source);
        }
    }
}

/// A pointer's pixels as QEMU sends them, native-endian ARGB words, turned into premultiplied RGBA.
/// Systems disagree on whether they're premultiplied already, which shows where a colour is
/// stronger than its alpha.
pub fn premultiplied_rgba(argb: &[u8]) -> Vec<u8> {
    let pixels = argb.as_chunks::<4>().0;
    let straight = pixels
        .iter()
        .any(|&[blue, green, red, alpha]| blue.max(green).max(red) > alpha);
    pixels
        .iter()
        .flat_map(|&[blue, green, red, alpha]| {
            let channel = |value: u8| {
                if straight {
                    ((u16::from(value) * u16::from(alpha) + 127) / 255) as u8
                } else {
                    value
                }
            };
            [channel(red), channel(green), channel(blue), alpha]
        })
        .collect()
}
