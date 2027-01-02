use std::path::{Path, PathBuf};
use std::sync::mpsc;

use adler::shell::Image;
use gio::glib;
use hayro::hayro_interpret::InterpreterSettings;
use hayro::hayro_syntax::{Pdf, page::Page};
use hayro::{PixmapSettings, RenderCache, RenderSettings, render};
use image::RgbaImage;

use super::{FRAME, Sender};

pub(super) struct Document {
    commands: mpsc::Sender<usize>,
    receiver: glib::JoinHandle<()>,
    out: Sender,
}

impl Document {
    pub(super) fn open(path: PathBuf, pdf: bool, id: u32, out: Sender) -> Self {
        let (commands, pages) = mpsc::channel();
        let (result, frames) = async_channel::bounded(1);
        std::thread::spawn(move || {
            if pdf {
                let _ = read_pdf(&path, pages, &result);
            } else if let Some(image) = picture(&path) {
                let _ = result.send_blocking((0, 1, image));
            }
        });
        let sender = out.clone();
        let receiver = glib::MainContext::ref_thread_default().spawn_local(async move {
            let mut shown = false;
            while let Ok((index, count, image)) = frames.recv().await {
                sender.frame(FRAME, Some(image));
                sender.send("preview.page", &(id, index, count));
                shown = true;
            }
            if !shown || pdf {
                sender.send("preview.error", &id);
            }
        });
        Self {
            commands,
            receiver,
            out,
        }
    }

    pub(super) fn page(&self, index: usize) {
        let _ = self.commands.send(index);
    }
}

impl Drop for Document {
    fn drop(&mut self) {
        self.receiver.abort();
        self.out.frame(FRAME, None);
    }
}

fn picture(path: &Path) -> Option<Image> {
    let pixels = match luft_app::thumbnails::preview(path, 2200) {
        Some(result) => result.ok()?,
        None => pixbuf(path, 2200)?,
    };
    let (width, height) = pixels.dimensions();
    let mut rgba = pixels.into_raw();
    for pixel in rgba.as_chunks_mut::<4>().0 {
        let alpha = u16::from(pixel[3]);
        if alpha != 255 {
            for value in &mut pixel[..3] {
                *value = ((u16::from(*value) * alpha + 127) / 255) as u8;
            }
        }
    }
    Some(Image::from_premultiplied(width, height, rgba))
}

fn pixbuf(path: &Path, max: i32) -> Option<RgbaImage> {
    let original = gdk_pixbuf::Pixbuf::from_file_at_scale(path, max, max, true).ok()?;
    let pixels = original.apply_embedded_orientation()?;
    let (width, height) = (pixels.width() as u32, pixels.height() as u32);
    let channels = pixels.n_channels() as usize;
    let data = pixels.read_pixel_bytes();
    let mut rgba = Vec::with_capacity((width * height * 4) as usize);
    for line in data.chunks(pixels.rowstride() as usize) {
        if channels == 4 {
            rgba.extend_from_slice(&line[..width as usize * channels]);
        } else {
            for pixel in line.chunks_exact(channels).take(width as usize) {
                rgba.extend_from_slice(pixel);
                rgba.push(255);
            }
        }
    }
    RgbaImage::from_raw(width, height, rgba)
}

pub(super) fn thumbnail(path: &Path, mime: &str, max: u32) -> Option<RgbaImage> {
    if mime == "application/pdf" {
        let page = cover(path, max as f32)?;
        RgbaImage::from_raw(page.width, page.height, page.pixels.to_vec())
    } else if mime.starts_with("image/") {
        pixbuf(path, max as i32)
    } else {
        super::pages::thumbnail(path, max)
    }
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
        let image = page_image(pages.get(index)?, &cache, 1600., 1800.)?;
        result.send_blocking((index, pages.len(), image)).ok()?;
        index = commands.recv().ok()?;
        if let Some(latest) = commands.try_iter().last() {
            index = latest;
        }
    }
}

pub(super) fn cover(path: &Path, max: f32) -> Option<Image> {
    if path.metadata().ok()?.len() > 32 * 1024 * 1024 {
        return None;
    }
    let document = Pdf::new(std::fs::read(path).ok()?).ok()?;
    page_image(document.pages().first()?, &RenderCache::new(), max, max)
}

fn page_image<'a>(
    page: &'a Page<'a>,
    cache: &RenderCache<'a>,
    max_width: f32,
    max_height: f32,
) -> Option<Image> {
    let (width, height) = page.render_dimensions();
    let scale = (max_width / width).min(max_height / height);
    if !scale.is_finite() || width * scale < 1. || height * scale < 1. {
        return None;
    }
    let pixmap = render(
        page,
        cache,
        &InterpreterSettings::default(),
        &RenderSettings::default(),
        &PixmapSettings {
            x_scale: scale,
            y_scale: scale,
            bg_color: hayro::vello_cpu::color::palette::css::WHITE,
        },
    );
    Some(Image::from_premultiplied_arc(
        pixmap.width().into(),
        pixmap.height().into(),
        pixmap.data_as_u8_slice().into(),
    ))
}
