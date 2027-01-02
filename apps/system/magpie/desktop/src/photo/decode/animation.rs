use std::fs::File;
use std::io::BufReader;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread::{self, Thread};
use std::time::{Duration, Instant};

use image::codecs::gif::GifDecoder;
use image::codecs::png::PngDecoder;
use image::codecs::webp::WebPDecoder;
use image::{AnimationDecoder, Frames, ImageFormat, ImageResult};

use super::{Pixels, from_rgba, sandboxed};

/// Anything faster is a picture that doesn't know how long it should be shown.
const FASTEST: Duration = Duration::from_millis(11);
const USUAL: Duration = Duration::from_millis(100);

#[derive(Clone, Copy)]
enum Reader {
    Common(ImageFormat),
    Sandboxed,
}

pub struct Animation {
    path: PathBuf,
    reader: Reader,
}

/// Stops an animation once dropped.
pub struct Playing {
    stop: Arc<AtomicBool>,
    thread: Thread,
}

impl Drop for Playing {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        self.thread.unpark();
    }
}

impl Animation {
    pub(super) fn common(path: &Path, format: ImageFormat) -> Self {
        Self {
            path: path.to_path_buf(),
            reader: Reader::Common(format),
        }
    }

    pub(super) fn sandboxed(path: &Path) -> Self {
        Self {
            path: path.to_path_buf(),
            reader: Reader::Sandboxed,
        }
    }

    /// Shows one picture after the other, over and over, holding only the one that comes next.
    pub fn play(&self, show: impl Fn(Pixels) + Send + 'static) -> Playing {
        let stop = Arc::new(AtomicBool::new(false));
        let (path, reader, stopped) = (self.path.clone(), self.reader, stop.clone());
        let thread = thread::spawn(move || {
            let mut due = Instant::now();
            let mut each = |pixels: Pixels, delay: Duration| {
                while let Some(left) = due.checked_duration_since(Instant::now()) {
                    thread::park_timeout(left);
                    if stopped.load(Ordering::Relaxed) {
                        return false;
                    }
                }
                show(pixels);
                due = due.max(Instant::now() - USUAL)
                    + if delay < FASTEST { USUAL } else { delay };
                !stopped.load(Ordering::Relaxed)
            };
            while match reader {
                Reader::Common(format) => common(&path, format, &mut each),
                Reader::Sandboxed => sandboxed::frames(&path, &mut each),
            } {}
        });
        Playing {
            stop,
            thread: thread.thread().clone(),
        }
    }
}

/// Goes through an animation once. False when it shouldn't start over.
fn common(path: &Path, format: ImageFormat, each: &mut dyn FnMut(Pixels, Duration) -> bool) -> bool {
    let Ok(frames) = read(path, format) else {
        return false;
    };
    for frame in frames {
        let Ok(frame) = frame else {
            return false;
        };
        let delay = frame.delay().into();
        if !each(from_rgba(frame.into_buffer()), delay) {
            return false;
        }
    }
    true
}

fn read(path: &Path, format: ImageFormat) -> ImageResult<Frames<'static>> {
    let file = BufReader::new(File::open(path)?);
    Ok(match format {
        ImageFormat::Gif => GifDecoder::new(file)?.into_frames(),
        ImageFormat::Png => PngDecoder::new(file)?.apng()?.into_frames(),
        _ => WebPDecoder::new(file)?.into_frames(),
    })
}
