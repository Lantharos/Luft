use std::path::Path;

use cairo::{Context, Format, ImageSurface};
use gio::File;
use image::RgbaImage;
use pangocairo::{functions, pango};

use super::super::text;
use super::Style;

pub fn thumbnail(path: &Path, size: u32) -> Option<RgbaImage> {
    let ext = super::extension(path);
    let text = if super::is_markup(&ext) {
        text::read(&File::for_path(path), true, true).ok()??
    } else if super::is_office(&ext) {
        super::office(path, true)?
    } else {
        return None;
    };
    let landscape = matches!(
        ext.as_str(),
        "pptx" | "pptm" | "ppsx" | "odp" | "xlsx" | "xlsm" | "ods"
    );
    let (w, h) = if landscape {
        (size, size * 9 / 16)
    } else {
        (size * 3 / 4, size)
    };
    let mut page = ImageSurface::create(Format::Rgb24, w as i32, h as i32).ok()?;
    let ctx = Context::new(&page).ok()?;
    ctx.set_source_rgb(1., 1., 1.);
    ctx.paint().ok()?;
    let layout = functions::create_layout(&ctx);
    let margin = (w as f64 * 0.085).round();
    layout.set_width(((w as f64 - margin * 2.) * pango::SCALE as f64) as i32);
    layout.set_wrap(pango::WrapMode::WordChar);
    let mut y = margin;
    ctx.rectangle(
        margin,
        margin,
        w as f64 - 2. * margin,
        h as f64 - 2. * margin,
    );
    ctx.clip();
    for (kind, value) in text.blocks {
        if y >= h as f64 - margin || (kind == Style::Slide && y > margin) {
            break;
        }
        if matches!(kind, Style::Link | Style::Picture | Style::Remote) {
            continue;
        }
        let title = matches!(kind, Style::Title | Style::Heading | Style::Slide);
        let family = if matches!(kind, Style::Code | Style::Plain | Style::Row) {
            "monospace"
        } else {
            "sans-serif"
        };
        let mut font = pango::FontDescription::from_string(family);
        let font_size = if title { 0.068 } else { 0.039 } * size as f64;
        font.set_absolute_size(font_size * pango::SCALE as f64);
        if title {
            font.set_weight(pango::Weight::Bold);
        }
        layout.set_font_description(Some(&font));
        layout.set_text(&value.chars().take(1500).collect::<String>());
        ctx.set_source_rgb(0.14, 0.15, 0.17);
        ctx.move_to(margin, y);
        functions::show_layout(&ctx, &layout);
        y += layout.pixel_size().1 as f64 + font_size * 0.65;
    }
    if y == margin {
        return None;
    }
    drop(ctx);
    let mut pixels = page.data().ok()?.to_vec();
    for pixel in pixels.as_chunks_mut::<4>().0 {
        let rgb = u32::from_ne_bytes(*pixel);
        *pixel = [(rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8, 255];
    }
    RgbaImage::from_raw(w, h, pixels)
}
