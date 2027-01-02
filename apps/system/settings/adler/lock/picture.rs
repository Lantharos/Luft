use adler::shell::Image;
use gdk_pixbuf::Pixbuf;
use gio::{glib, prelude::*};
use image::{Rgba, RgbaImage, imageops::fast_blur};
use serde::Deserialize;

use crate::Sender;

const SAMPLES: [(&str, &str); 6] = [
    ("frosted", "settings.lock.frosted"),
    ("fluted", "settings.lock.fluted"),
    ("luca", "settings.lock.luca"),
    ("maris", "settings.lock.maris"),
    ("rina", "settings.lock.rina"),
    ("clear", "settings.lock.clear"),
];
const FRAME: &str = "settings.lock";

#[derive(Deserialize)]
struct Preview {
    picture: String,
    #[serde(default)]
    material: String,
    dark: bool,
}

impl Preview {
    fn load(&self, width: i32, height: i32) -> Option<Pixbuf> {
        let path = gio::File::for_commandline_arg(&self.picture).path()?;
        let (_, w, h) = Pixbuf::file_info(&path)?;
        let scale = (width as f64 / w as f64).max(height as f64 / h as f64);
        Pixbuf::from_file_at_scale(
            path,
            (w as f64 * scale).ceil() as i32,
            (h as f64 * scale).ceil() as i32,
            false,
        )
        .ok()
    }

    fn render(&self, source: &Pixbuf, target_width: i32, target_height: i32) -> Option<Image> {
        let (zoom, blur, saturation, brightness) = match self.material.as_str() {
            "frosted" => (1.28, 0.06, if self.dark { 1.0 } else { 1.5 }, 0.65),
            "luca" => (1.13, 0.025, if self.dark { 1.35 } else { 1.4 }, 0.78),
            "maris" => (1.2, 0.04, if self.dark { 0.5 } else { 0.55 }, 0.56),
            "rina" => (1.04, 0.007, 1.1, 0.94),
            "fluted" => (1.03, 0.0055, 1.0, 0.45),
            "clear" => (1.0, 0.0, 1.0, 1.0),
            _ => return None,
        };
        let width = source.width();
        let height = source.height();
        let scale =
            (width as f64 / target_width as f64).min(height as f64 / target_height as f64) / zoom;
        let pixels = source.read_pixel_bytes();
        let stride = source.rowstride() as usize;
        let channels = source.n_channels() as usize;
        let light = !self.dark && !matches!(self.material.as_str(), "rina" | "clear");
        let image = RgbaImage::from_fn(target_width as u32, target_height as u32, |x, y| {
            let row = ((y as i32 - target_height / 2) as f64 * scale + height as f64 / 2.) as usize;
            let column =
                ((x as i32 - target_width / 2) as f64 * scale + width as f64 / 2.) as usize;
            let i = row * stride + column * channels;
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
        let mut image = if blur > 0. {
            fast_blur(&image, blur * target_height as f32)
        } else {
            image
        };
        if self.material == "fluted" {
            for (x, _, pixel) in image.enumerate_pixels_mut() {
                let rib = x * 56 % target_width as u32;
                for c in &mut pixel.0[..3] {
                    if rib < 56 {
                        *c = c.saturating_add(22);
                    } else if rib >= target_width as u32 - 56 {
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
            let result = gio::spawn_blocking(move || {
                let source = preview.load(576, 324)?;
                preview.render(&source, 448, 252)
            })
            .await;
            out.frame(FRAME, result.ok().flatten());
        }));
    }
}

#[derive(Default)]
pub(super) struct Samples(Option<glib::JoinHandle<()>>);

impl Samples {
    pub(super) fn change(&mut self, out: &Sender, json: &str) {
        if let Some(work) = self.0.take() {
            work.abort();
        }
        let Ok(mut preview) = serde_json::from_str::<Preview>(json) else {
            for (_, frame) in SAMPLES {
                out.frame(frame, None);
            }
            return;
        };
        let out = out.clone();
        self.0 = Some(glib::spawn_future_local(async move {
            let images = gio::spawn_blocking(move || {
                let source = preview.load(288, 162);
                SAMPLES.map(|(material, frame)| {
                    preview.material = material.to_owned();
                    (
                        frame,
                        source.as_ref().and_then(|s| preview.render(s, 224, 126)),
                    )
                })
            })
            .await;
            if let Ok(images) = images {
                for (frame, image) in images {
                    out.frame(frame, image);
                }
            }
        }));
    }
}
