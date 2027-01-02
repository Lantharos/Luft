//! Memory that NVIDIA's decoders write to, shared with the graphics card's other programs. Its
//! library only comes with GStreamer's own decoders, so it is opened when one of them is used.

use std::ffi::{c_int, c_uint, c_void};
use std::os::fd::BorrowedFd;
use std::sync::{LazyLock, Mutex};

use adler::video::{VideoBuffer, VideoHandle};
use gstreamer as gst;
use gstreamer::glib;
use gstreamer::glib::translate::{ToGlibPtr, from_glib_full};
use gstreamer::prelude::*;
use gstreamer_video::VideoInfo;
use libloading::Library;

pub const MEMORY: &str = "memory:CUDAMemory";

/// What its allocator calls it.
const KIND: &str = "gst.cuda.memory";
const LIBRARY: &str = "libgstcuda-1.0.so.0";
/// Memory that can be exported comes in steps of this size.
const STEP_BYTES: usize = 2 * 1024 * 1024;
const ALLOC_MMAP: c_int = 2;
const LEAST_BUFFERS: u32 = 4;
/// Only decoders that always copy write to buffers that can be exported.
const SURFACES: &str = "num-output-surfaces";

type Object = *mut c_void;

struct Cuda {
    context_new: unsafe extern "C" fn(c_uint) -> Object,
    wrap_context: unsafe extern "C" fn(Object) -> *mut gst::ffi::GstContext,
    pool_new: unsafe extern "C" fn(Object) -> *mut gst::ffi::GstBufferPool,
    set_alloc_method: unsafe extern "C" fn(*mut gst::ffi::GstStructure, c_int),
    sync: unsafe extern "C" fn(*mut gst::ffi::GstMemory),
    export: unsafe extern "C" fn(*mut gst::ffi::GstMemory, *mut c_int) -> glib::ffi::gboolean,
    device: [u8; 16],
}

/// What the decoders of every player share while there are any.
static CONTEXT: LazyLock<Mutex<glib::WeakRef<gst::Object>>> = LazyLock::new(Mutex::default);

static CUDA: LazyLock<Option<Cuda>> = LazyLock::new(|| unsafe { Cuda::open() });

impl Cuda {
    unsafe fn open() -> Option<Self> {
        let library = Box::leak(Box::new(unsafe { Library::new(LIBRARY) }.ok()?));
        macro_rules! find {
            ($name:literal) => {
                *unsafe { library.get($name) }.ok()?
            };
        }
        let load: unsafe extern "C" fn() -> glib::ffi::gboolean = find!(b"gst_cuda_load_library");
        let init: unsafe extern "C" fn(c_uint) -> c_int = find!(b"CuInit");
        let find_device: unsafe extern "C" fn(*mut c_int, c_int) -> c_int = find!(b"CuDeviceGet");
        let uuid: unsafe extern "C" fn(*mut [u8; 16], c_int) -> c_int = find!(b"CuDeviceGetUuid");
        let (mut number, mut device) = (0, [0; 16]);
        let ready = unsafe {
            load() != 0
                && init(0) == 0
                && find_device(&mut number, 0) == 0
                && uuid(&mut device, number) == 0
        };
        ready.then_some(())?;
        Some(Self {
            context_new: find!(b"gst_cuda_context_new"),
            wrap_context: find!(b"gst_context_new_cuda_context"),
            pool_new: find!(b"gst_cuda_buffer_pool_new"),
            set_alloc_method: find!(b"gst_buffer_pool_config_set_cuda_alloc_method"),
            sync: find!(b"gst_cuda_memory_sync"),
            export: find!(b"gst_cuda_memory_export"),
            device,
        })
    }
}

/// Has one of NVIDIA's decoders write to memory that can be shared.
pub fn prepare(element: &gst::Element) {
    if !element.has_property(SURFACES) {
        return;
    }
    let Some(cuda) = &*CUDA else {
        return;
    };
    element.set_property(SURFACES, 1_u32);
    let shared = CONTEXT.lock().expect("nothing panics while holding it");
    let context = shared.upgrade().or_else(|| {
        let made = unsafe { (cuda.context_new)(0) }.cast::<gst::ffi::GstObject>();
        let made: gst::Object = (!made.is_null()).then(|| unsafe { from_glib_full(made) })?;
        shared.set(Some(&made));
        Some(made)
    });
    if let Some(context) = context {
        let context: *mut gst::ffi::GstObject = context.to_glib_none().0;
        let wrapped: gst::Context =
            unsafe { from_glib_full((cuda.wrap_context)(context.cast::<c_void>())) };
        element.set_context(&wrapped);
    }
}

/// Offers a decoder buffers that can be shared, when it's one of NVIDIA's.
pub fn offer_pool(query: &mut gst::query::Allocation) -> Option<()> {
    let caps = query.get_owned().0?;
    caps.features(0)?.contains(MEMORY).then_some(())?;
    let cuda = CUDA.as_ref()?;
    let context = CONTEXT.lock().ok()?.upgrade()?;
    let size = VideoInfo::from_caps(&caps).ok()?.size() as u32;
    let pool: gst::BufferPool = unsafe {
        let context: *mut gst::ffi::GstObject = context.to_glib_none().0;
        from_glib_full((cuda.pool_new)(context.cast()))
    };
    let mut config = pool.config();
    config.set_params(Some(&caps), size, LEAST_BUFFERS, 0);
    config.add_option(gstreamer_video::BUFFER_POOL_OPTION_VIDEO_META);
    unsafe { (cuda.set_alloc_method)(config.as_mut_ptr(), ALLOC_MMAP) };
    pool.set_config(config).ok()?;
    let (_, size, least, most) = pool.config().params()?;
    query.add_allocation_pool(Some(&pool), size, least, most);
    Some(())
}

pub fn holds(memory: &gst::MemoryRef) -> bool {
    memory
        .allocator()
        .is_some_and(|allocator| allocator.memory_type() == KIND)
}

/// Waits until the decoder has written everything.
pub fn settle(memory: &gst::MemoryRef) {
    if let Some(cuda) = &*CUDA {
        unsafe { (cuda.sync)(memory.as_ptr().cast_mut()) };
    }
}

pub fn export(memory: &gst::MemoryRef) -> Option<VideoBuffer> {
    let cuda = CUDA.as_ref()?;
    let mut fd = -1;
    let exported = unsafe { (cuda.export)(memory.as_ptr().cast_mut(), &mut fd) };
    (exported != 0).then_some(())?;
    let fd = unsafe { BorrowedFd::borrow_raw(fd) }
        .try_clone_to_owned()
        .ok()?;
    let size = memory.maxsize().next_multiple_of(STEP_BYTES) as u64;
    let device = cuda.device;
    Some(VideoBuffer::new(fd, size, VideoHandle::Opaque { device }))
}
