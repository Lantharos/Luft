use super::{Source, failed, unreadable};
use cairo::{Context, Format, ImageSurface, PdfSurface};
use gdk_pixbuf::Pixbuf;
use luft_app::portal::print::Layout;
use pangocairo::{functions, pango};
use std::fs::File;
use std::io::{BufRead, BufReader, Seek};
use std::path::Path;

const POINTS_PER_MM: f64 = 72. / 25.4;
const FONT_SIZE: f64 = 10.;
const LINE_HEIGHT: f64 = FONT_SIZE * 1.45;

struct Area {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

pub(super) fn sheets(sources: &[Source], layout: &Layout) -> Result<File, String> {
    let width = layout.width_mm * POINTS_PER_MM;
    let height = layout.height_mm * POINTS_PER_MM;
    let [top, right, bottom, left] = layout.margins_mm.map(|v| v * POINTS_PER_MM);
    let area = Area {
        x: left,
        y: top,
        width: width - left - right,
        height: height - top - bottom,
    };
    if area.width < FONT_SIZE || area.height < LINE_HEIGHT {
        return Err(failed("Margins exceed the printable area"));
    }
    let mut file = tempfile::tempfile().map_err(failed)?;
    let surface =
        PdfSurface::for_stream(width, height, file.try_clone().map_err(failed)?).map_err(failed)?;
    let canvas = Context::new(&surface).map_err(failed)?;
    for source in sources {
        match source {
            Source::Text(path) => area.text(&canvas, path)?,
            Source::Image(path) => area.image(&canvas, path)?,
            Source::Pdf(_) => unreachable!(),
        }
        canvas.show_page().map_err(failed)?;
    }
    drop(canvas);
    surface.finish_output_stream().map_err(failed)?;
    file.rewind().map_err(failed)?;
    Ok(file)
}

impl Area {
    fn text(&self, canvas: &Context, path: &Path) -> Result<(), String> {
        let file = File::open(path).map_err(|_| unreadable(path))?;
        let layout = functions::create_layout(canvas);
        let scale = f64::from(pango::SCALE);
        let mut font = pango::FontDescription::from_string("monospace");
        font.set_absolute_size(FONT_SIZE * scale);
        layout.set_font_description(Some(&font));
        layout.set_text("    ");
        let mut tabs = pango::TabArray::new(1, false);
        tabs.set_tab(0, pango::TabAlign::Left, layout.size().0);
        layout.set_tabs(Some(&tabs));
        layout.set_width((self.width * scale) as i32);
        layout.set_wrap(pango::WrapMode::WordChar);
        let mut y = self.y;
        for bytes in BufReader::new(file).split(b'\n') {
            let bytes = bytes.map_err(|_| unreadable(path))?;
            if bytes.contains(&0) {
                return Err(unreadable(path));
            }
            layout.set_text(&String::from_utf8_lossy(
                bytes.strip_suffix(b"\r").unwrap_or(&bytes),
            ));
            let mut lines = layout.iter();
            while let Some(line) = lines.line_readonly() {
                let (_, rect) = lines.line_extents();
                let height = LINE_HEIGHT.max(f64::from(rect.height()) / scale);
                if y > self.y && y + height > self.y + self.height {
                    canvas.show_page().map_err(failed)?;
                    y = self.y;
                }
                let baseline = f64::from(lines.baseline() - rect.y()) / scale;
                canvas.move_to(self.x + f64::from(rect.x()) / scale, y + baseline);
                functions::show_layout_line(canvas, &line);
                y += height;
                if !lines.next_line() {
                    break;
                }
            }
        }
        Ok(())
    }

    fn image(&self, canvas: &Context, path: &Path) -> Result<(), String> {
        let bytes =
            gio::glib::Bytes::from_owned(std::fs::read(path).map_err(|_| unreadable(path))?);
        let stream = gio::MemoryInputStream::from_bytes(&bytes);
        let source =
            Pixbuf::from_stream(&stream, gio::Cancellable::NONE).map_err(|_| unreadable(path))?;
        let unchanged = source
            .option("orientation")
            .is_none_or(|value| value == "1");
        let pixels = if unchanged {
            source
        } else {
            source
                .apply_embedded_orientation()
                .ok_or_else(|| unreadable(path))?
        };
        let width = f64::from(pixels.width());
        let height = f64::from(pixels.height());
        let scale = 0.75_f64.min(self.width / width).min(self.height / height);
        let image = image_surface(&pixels)?;
        if unchanged && bytes.starts_with(&[0xff, 0xd8, 0xff]) {
            image
                .set_mime_data(cairo::MIME_TYPE_JPEG, bytes)
                .map_err(failed)?;
        }
        canvas.save().map_err(failed)?;
        canvas.translate(
            self.x + (self.width - width * scale) / 2.,
            self.y + (self.height - height * scale) / 2.,
        );
        canvas.scale(scale, scale);
        canvas.set_source_surface(&image, 0., 0.).map_err(failed)?;
        canvas.paint().map_err(failed)?;
        canvas.restore().map_err(failed)
    }
}

fn image_surface(pixels: &Pixbuf) -> Result<ImageSurface, String> {
    let channels = pixels.n_channels() as usize;
    let mut image =
        ImageSurface::create(Format::ARgb32, pixels.width(), pixels.height()).map_err(failed)?;
    let stride = image.stride() as usize;
    let source = pixels.read_pixel_bytes();
    for (source, dest) in source
        .chunks(pixels.rowstride() as usize)
        .zip(image.data().map_err(failed)?.chunks_mut(stride))
    {
        for (color, pixel) in source
            .chunks_exact(channels)
            .zip(dest.as_chunks_mut::<4>().0)
        {
            let alpha = u32::from(color.get(3).copied().unwrap_or(255));
            let channel = |c| (u32::from(c) * alpha + 127) / 255;
            let value =
                alpha << 24 | channel(color[0]) << 16 | channel(color[1]) << 8 | channel(color[2]);
            *pixel = value.to_ne_bytes();
        }
    }
    Ok(image)
}
