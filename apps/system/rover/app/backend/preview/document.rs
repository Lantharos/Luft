use std::path::{Path, PathBuf};
use std::sync::mpsc;

use adler::{App, Channel, Image};
use hayro::RenderCache;
use hayro::hayro_syntax::Pdf;
use image::RgbaImage;

use tokio::task::JoinHandle;

use super::{FRAME, Shown};
use crate::pictures;

pub struct Document {
    commands: mpsc::Sender<usize>,
    receiver: JoinHandle<()>,
    app: App,
}

impl Document {
    pub fn open(path: PathBuf, pdf: bool, app: App, told: Channel<Shown>) -> Self {
        let (commands, pages) = mpsc::channel();
        let (result, frames) = async_channel::bounded(1);
        std::thread::spawn(move || {
            if pdf {
                let _ = read_pdf(&path, pages, &result);
            } else if let Some(image) = pictures::read(&path, 2200) {
                let _ = result.send_blocking((0, 1, image));
            }
        });
        let window = app.clone();
        let receiver = adler::spawn(async move {
            let mut shown = false;
            while let Ok((index, count, image)) = frames.recv().await {
                window.frame(FRAME, Some(image));
                told.send(Shown::Page { index, count });
                shown = true;
            }
            if !shown || pdf {
                told.send(Shown::Failed);
            }
        });
        Self {
            commands,
            receiver,
            app,
        }
    }

    pub fn page(&self, index: usize) {
        let _ = self.commands.send(index);
    }
}

impl Drop for Document {
    fn drop(&mut self) {
        self.receiver.abort();
        self.app.frame(FRAME, None);
    }
}

pub fn thumbnail(path: &Path, mime: &str, max: u32) -> Option<RgbaImage> {
    pictures::thumbnail(path, mime, max).or_else(|| super::pages::thumbnail(path, max))
}

fn read_pdf(
    path: &Path,
    commands: mpsc::Receiver<usize>,
    result: &async_channel::Sender<(usize, usize, Image)>,
) -> Option<()> {
    let document = Pdf::new(std::fs::read(path).ok()?).ok()?;
    let pages = document.pages();
    let cache = RenderCache::new();
    let mut index = 0;
    loop {
        if result.is_closed() {
            return None;
        }
        let image = pictures::page(pages.get(index)?, &cache, 1600., 1800.)?;
        result.send_blocking((index, pages.len(), image)).ok()?;
        index = commands.recv().ok()?;
        if let Some(latest) = commands.try_iter().last() {
            index = latest;
        }
    }
}
