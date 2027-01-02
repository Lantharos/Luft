//! Frames that stay on the graphics card.

use std::os::fd::BorrowedFd;
use std::sync::LazyLock;

use adler::video::{VideoBuffer, VideoHandle, VideoMemory, VideoPlane};
use gstreamer as gst;
use gstreamer::glib::translate::IntoGlib;
use gstreamer_allocators::DmaBufMemory;
use gstreamer_video::{VideoInfo, VideoMeta};
use rustix::fs::{SeekFrom, seek};

use super::cuda;

static KNOWN_AS: LazyLock<gst::glib::Quark> =
    LazyLock::new(|| gst::glib::Quark::from_str("luft-video-buffer"));

/// Where the planes of a frame are on the graphics card, or the buffer back when it isn't there.
pub fn memory(
    buffer: gst::Buffer,
    info: &VideoInfo,
    modifier: u64,
    count: usize,
) -> Result<VideoMemory, gst::Buffer> {
    let Some(planes) = planes(&buffer, info, count) else {
        return Err(buffer);
    };
    Ok(VideoMemory::Card {
        modifier,
        planes,
        keep: Box::new(buffer),
    })
}

fn planes(buffer: &gst::Buffer, info: &VideoInfo, count: usize) -> Option<Vec<VideoPlane>> {
    let meta = buffer.meta::<VideoMeta>();
    let (offsets, strides) = match &meta {
        Some(meta) => (meta.offset(), meta.stride()),
        None => (info.offset(), info.stride()),
    };
    (0..count)
        .map(|plane| {
            let (memories, skip) = buffer.find_memory(offsets[plane]..offsets[plane] + 1)?;
            let memory = buffer.peek_memory(memories.start);
            if cuda::holds(memory) {
                cuda::settle(memory);
            }
            let buffer = known(memory)?;
            Some(VideoPlane {
                buffer,
                offset: (memory.offset() + skip).try_into().ok()?,
                stride: strides[plane].try_into().ok()?,
            })
        })
        .collect()
}

/// Decoders write to the same few buffers over and over, so each one keeps what it is known as.
fn known(memory: &gst::MemoryRef) -> Option<VideoBuffer> {
    let object = memory.as_ptr().cast_mut().cast::<gst::ffi::GstMiniObject>();
    let quark = KNOWN_AS.into_glib();
    unsafe {
        let kept = gst::ffi::gst_mini_object_get_qdata(object, quark).cast::<VideoBuffer>();
        if let Some(kept) = kept.as_ref() {
            return Some(kept.clone());
        }
        let buffer = export(memory)?;
        gst::ffi::gst_mini_object_set_qdata(
            object,
            quark,
            Box::into_raw(Box::new(buffer.clone())).cast(),
            Some(forget),
        );
        Some(buffer)
    }
}

unsafe extern "C" fn forget(kept: gst::glib::ffi::gpointer) {
    drop(unsafe { Box::from_raw(kept.cast::<VideoBuffer>()) });
}

fn export(memory: &gst::MemoryRef) -> Option<VideoBuffer> {
    if let Some(dmabuf) = memory.downcast_memory_ref::<DmaBufMemory>() {
        let fd = unsafe { BorrowedFd::borrow_raw(dmabuf.fd()) }
            .try_clone_to_owned()
            .ok()?;
        let size = seek(&fd, SeekFrom::End(0)).ok()?;
        return Some(VideoBuffer::new(fd, size, VideoHandle::Dmabuf));
    }
    cuda::holds(memory).then(|| cuda::export(memory))?
}
