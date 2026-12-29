use adler::Image;
use gdk_pixbuf::Pixbuf;
use gio::{glib, prelude::*};
use image::{Rgba, RgbaImage, imageops::fast_blur};
use serde::Deserialize;

use crate::Sender;

const WIDTH: i32 = 384;
const HEIGHT: i32 = 216;
const FRAME: &str = "settings.lock";

#[derive(Deserialize)]
struct Preview {
    picture: String,
    material: String,
    dark: bool,
}

impl Preview {
    fn render(self) -> Option<Image> {
        let (zoom, blur, saturation, brightness) = match self.material.as_str() {
            "frosted" => (1.28, 0.06, if self.dark { 1.0 } else { 1.5 }, 0.65),
            "luca" => (1.13, 0.025, if self.dark { 1.35 } else { 1.4 }, 0.78),
            "maris" => (1.2, 0.04, if self.dark { 0.5 } else { 0.55 }, 0.56),
            "rina" => (1.04, 0.007, 1.1, 0.94),
            "fluted" => (1.03, 0.0055, 1.0, 0.45),
            _ => return None,
        };
        let path = gio::File::for_commandline_arg(&self.picture).path()?;
        let (_, w, h) = Pixbuf::file_info(&path)?;
        let factor = (WIDTH as f64 / w as f64).max(HEIGHT as f64 / h as f64) * zoom;
        let (width, height) = (
            (w as f64 * factor).ceil() as i32,
            (h as f64 * factor).ceil() as i32,
        );
        let source = Pixbuf::from_file_at_scale(path, width, height, false).ok()?;
        let pixels = source.read_pixel_bytes();
        let stride = source.rowstride() as usize;
        let channels = source.n_channels() as usize;
        let light = !self.dark && self.material != "rina";
        let image = RgbaImage::from_fn(WIDTH as u32, HEIGHT as u32, |x, y| {
            let row = y as i32 + (height - HEIGHT) / 2;
            let column = x as i32 + (width - WIDTH) / 2;
            let i = row as usize * stride + column as usize * channels;
            let p = &pixels[i..];
            let gray = 0.213 * p[0] as f32 + 0.715 * p[1] as f32 + 0.072 * p[2] as f32;
            let channel = |c: u8| {
                let value = gray + (c as f32 - gray) * saturation;
                if light {
                    (value * 0.7 + 76.5) as u8
                } else {
                    (value * brightness) as u8
                }
            };
            Rgba([channel(p[0]), channel(p[1]), channel(p[2]), 255])
        });
        let mut image = fast_blur(&image, blur * HEIGHT as f32);
        if self.material == "fluted" {
            for (x, _, pixel) in image.enumerate_pixels_mut() {
                let rib = x * 56 % WIDTH as u32;
                for c in &mut pixel.0[..3] {
                    if rib < 56 {
                        *c = c.saturating_add(22);
                    } else if rib >= WIDTH as u32 - 56 {
                        *c = c.saturating_sub(24);
                    }
                }
            }
        }
        Some(Image::from_premultiplied(
            image.width(),
            image.height(),
            image.into_raw(),
        ))
    }
}

#[derive(Default)]
pub(super) struct Glass(Option<glib::JoinHandle<()>>);

impl Glass {
    pub(super) fn change(&mut self, out: &Sender, json: &str) {
        if let Some(work) = self.0.take() {
            work.abort();
        }
        let Ok(preview) = serde_json::from_str::<Preview>(json) else {
            out.frame(FRAME, None);
            return;
        };
        let out = out.clone();
        self.0 = Some(glib::spawn_future_local(async move {
            let result = gio::spawn_blocking(move || preview.render()).await;
            out.frame(FRAME, result.ok().flatten());
        }));
    }
}
