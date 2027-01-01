use std::ops::{Deref, DerefMut};
use std::slice;

const PAGE: usize = 4096;

#[derive(Clone)]
#[repr(C, align(4096))]
struct Page([u8; PAGE]);

/// Bytes that start at a page, which a drive that's read and written directly asks for.
pub struct Buffer {
    pages: Vec<Page>,
    length: usize,
}

impl Buffer {
    pub fn zeroed(length: usize) -> Self {
        Self {
            pages: vec![Page([0; PAGE]); length.div_ceil(PAGE)],
            length,
        }
    }
}

impl Deref for Buffer {
    type Target = [u8];

    fn deref(&self) -> &[u8] {
        // SAFETY: the pages are plain bytes next to each other, and `length` is within them.
        unsafe { slice::from_raw_parts(self.pages.as_ptr().cast(), self.length) }
    }
}

impl DerefMut for Buffer {
    fn deref_mut(&mut self) -> &mut [u8] {
        // SAFETY: as in `deref`, and they're borrowed mutably.
        unsafe { slice::from_raw_parts_mut(self.pages.as_mut_ptr().cast(), self.length) }
    }
}
