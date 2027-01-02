use std::path::Path;
use std::sync::{LazyLock, mpsc};
use std::thread;
use std::time::Duration;

use gio::glib;
use glycin::{Frame, Image, Loader, MainContextSelector, MemoryFormat, MemoryFormatSelection};
use tokio::runtime::Runtime;

use super::{Animation, Opened, Pixels, failed};

static RUNTIME: LazyLock<Runtime> = LazyLock::new(|| {
    tokio::runtime::Builder::new_multi_thread()
        .worker_threads(1)
        .enable_all()
        .build()
        .expect("a thread can start")
});

static CONTEXT: LazyLock<glib::MainContext> = LazyLock::new(|| {
    let context = glib::MainContext::new();
    let running = context.clone();
    thread::spawn(move || {
        let _entered = RUNTIME.enter();
        let _ = running.with_thread_default(|| {
            glib::MainLoop::new(Some(&running), false).run();
        });
    });
    context
});

/// Reads a picture with the loaders of the system, each in a sandbox of its own.
pub(super) fn open(path: &Path) -> Result<Opened, String> {
    let file = gio::File::for_path(path);
    let (first, delay) = wait(async move {
        let mut image = load(file).await?;
        next(&mut image).await
    })?;
    Ok(match delay {
        Some(_) => Opened::Moving(first, Animation::sandboxed(path)),
        None => Opened::Picture(first),
    })
}

/// Goes through an animation once. False when it shouldn't start over.
pub(super) fn frames(path: &Path, each: &mut dyn FnMut(Pixels, Duration) -> bool) -> bool {
    let (sender, mut receiver) = tokio::sync::mpsc::channel(1);
    let file = gio::File::for_path(path);
    CONTEXT.spawn(async move {
        let Ok(mut image) = load(file).await else {
            return;
        };
        while let Ok((pixels, Some(delay))) = next(&mut image).await {
            if sender.send((pixels, delay)).await.is_err() {
                return;
            }
        }
    });
    let mut shown = false;
    while let Some((pixels, delay)) = receiver.blocking_recv() {
        shown = true;
        if !each(pixels, delay) {
            return false;
        }
    }
    shown
}

fn wait<T: Send + 'static>(
    work: impl Future<Output = Result<T, String>> + Send + 'static,
) -> Result<T, String> {
    let (sender, receiver) = mpsc::channel();
    CONTEXT.spawn(async move {
        let _ = sender.send(work.await);
    });
    receiver.recv().map_err(failed)?
}

async fn load(file: gio::File) -> Result<Image, String> {
    let mut loader = Loader::new(file);
    loader
        .accepted_memory_formats(
            MemoryFormatSelection::R8g8b8 | MemoryFormatSelection::R8g8b8a8Premultiplied,
        )
        .main_context_selector(MainContextSelector::Specific(CONTEXT.clone()));
    loader.load().await.map_err(failed)
}

async fn next(image: &mut Image) -> Result<(Pixels, Option<Duration>), String> {
    let frame = image.next_frame().await.map_err(failed)?;
    let delay = frame.delay();
    Ok((pixels(&frame), delay))
}

fn pixels(frame: &Frame) -> Pixels {
    let (width, height) = (frame.width(), frame.height());
    let opaque = matches!(frame.memory_format(), MemoryFormat::R8g8b8);
    let row = width as usize * if opaque { 3 } else { 4 };
    let mut rgba = Vec::with_capacity(width as usize * height as usize * 4);
    for line in frame
        .buf_slice()
        .chunks(frame.stride() as usize)
        .take(height as usize)
    {
        if opaque {
            rgba.extend(
                line[..row]
                    .as_chunks::<3>()
                    .0
                    .iter()
                    .flat_map(|&[r, g, b]| [r, g, b, 255]),
            );
        } else {
            rgba.extend_from_slice(&line[..row]);
        }
    }
    Pixels {
        width,
        height,
        rgba,
    }
}
