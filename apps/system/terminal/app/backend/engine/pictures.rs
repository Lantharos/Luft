//! The pictures programs show among their text.

use std::collections::HashMap;
use std::env::temp_dir;
use std::time::{Duration, Instant};

use adler::Image;
use adler::grid::{GridLayer, GridPicture};
use libghostty_vt::error::Result;
use libghostty_vt::kitty::graphics::{Graphics, ImageFormat};
use libghostty_vt::render::{ImageIteration, ImageIterator, ImageLayer, ImageProtocol, Snapshot};
use libghostty_vt::sys::{PNG_DECODER, RustPngDecoder};

use super::Terminal;

/// How many bytes of pictures a terminal keeps.
const KEPT: u64 = 320_000_000;

/// What a program would write to take away every picture.
pub const FORGET: &[u8] = b"\x1b_Ga=d,d=A,q=2\x1b\\";

/// Has to happen before the first terminal is made.
pub fn read_png() -> Result<()> {
    static DECODER: RustPngDecoder = RustPngDecoder::new();
    PNG_DECODER.install(&DECODER)
}

pub fn allow(terminal: &mut Terminal) -> Result<()> {
    terminal
        .set_kitty_image_storage_limit(Some(KEPT))?
        .allow_kitty_image_from_file(true)?
        .allow_kitty_image_from_shared_mem(true)?
        .set_kitty_image_temp_file_dir(Some(temp_dir().as_path()))?;
    Ok(())
}

pub struct Pictures {
    iterator: ImageIterator<'static>,
    /// What Ghostty calls the pictures shown last, and the size of the cells they were in.
    shown: Option<(u64, [u32; 2])>,
    /// The pictures that are shown, and which version of them.
    loaded: HashMap<u32, (u64, Image)>,
    clock: Instant,
    next_frame: Option<Instant>,
}

impl Pictures {
    pub fn new() -> Result<Self> {
        Ok(Self {
            iterator: ImageIterator::new()?,
            shown: None,
            loaded: HashMap::new(),
            clock: Instant::now(),
            next_frame: None,
        })
    }

    /// When a picture that moves has something new to show.
    pub fn next_frame(&self) -> Option<Instant> {
        self.next_frame
    }

    pub fn play(&mut self, terminal: &Terminal) -> Result<()> {
        let now = self.clock.elapsed().as_millis() as u64;
        self.next_frame = terminal
            .kitty_graphics()?
            .tick_animation(now)?
            .map(|due| self.clock + Duration::from_millis(due));
        Ok(())
    }

    /// The pictures in sight, if they aren't the ones from last time.
    pub fn changed(
        &mut self,
        terminal: &Terminal,
        snapshot: &Snapshot<'static, '_>,
        cell: [u32; 2],
    ) -> Result<Option<Vec<GridPicture>>> {
        let now = Some((snapshot.image_placements_generation()?, cell));
        if std::mem::replace(&mut self.shown, now) == now {
            return Ok(None);
        }
        let stored = terminal.kitty_graphics()?;
        let mut before = std::mem::take(&mut self.loaded);
        let mut found = Vec::new();
        let mut placements = self.iterator.update(snapshot)?;
        while let Some(placement) = placements.next() {
            let Ok(ImageProtocol::Kitty) = placement.protocol() else {
                continue;
            };
            let (id, version) = (placement.image_id()?, placement.image_generation()?);
            let image = match self.loaded.get(&id).cloned().or_else(|| before.remove(&id)) {
                Some((loaded, image)) if loaded == version => image,
                _ => match load(&stored, id)? {
                    Some(image) => image,
                    None => continue,
                },
            };
            self.loaded.insert(id, (version, image.clone()));
            let layer = placement.layer()?;
            found.push((
                (layer as i32, placement.z()?),
                place(placement, image, layer, cell)?,
            ));
        }
        found.sort_by_key(|&(order, _)| order);
        Ok(Some(
            found.into_iter().map(|(_, picture)| picture).collect(),
        ))
    }
}

fn place(
    placement: &ImageIteration<'_, '_>,
    image: Image,
    layer: ImageLayer,
    cell: [u32; 2],
) -> Result<GridPicture> {
    let [width, height] = cell.map(|side| side as f32);
    let (across, down) = (image.width as f32, image.height as f32);
    Ok(GridPicture {
        layer: match layer {
            ImageLayer::BelowBackground => GridLayer::UnderBackgrounds,
            ImageLayer::BelowText => GridLayer::UnderText,
            ImageLayer::AboveText => GridLayer::OverText,
        },
        rect: [
            placement.viewport_col()? as f32 * width + placement.cell_offset_x()? as f32,
            placement.viewport_row()? as f32 * height + placement.cell_offset_y()? as f32,
            placement.pixel_width()? as f32,
            placement.pixel_height()? as f32,
        ],
        part: [
            placement.source_x()? as f32 / across,
            placement.source_y()? as f32 / down,
            placement.source_width()? as f32 / across,
            placement.source_height()? as f32 / down,
        ],
        image,
    })
}

fn load(stored: &Graphics<'_>, id: u32) -> Result<Option<Image>> {
    let Some(image) = stored.image(id) else {
        return Ok(None);
    };
    let Some(data) = image.data()? else {
        return Ok(None);
    };
    let faded = |channel: u8, alpha: u8| (u16::from(channel) * u16::from(alpha) / 255) as u8;
    let pixels = match image.format()? {
        ImageFormat::Rgb => pixels(data, |&[r, g, b]| [r, g, b, u8::MAX]),
        ImageFormat::Rgba => pixels(data, |&[r, g, b, a]| {
            [faded(r, a), faded(g, a), faded(b, a), a]
        }),
        ImageFormat::Gray => pixels(data, |&[gray]| [gray, gray, gray, u8::MAX]),
        ImageFormat::GrayAlpha => pixels(data, |&[gray, a]| {
            let gray = faded(gray, a);
            [gray, gray, gray, a]
        }),
        _ => return Ok(None),
    };
    let (width, height) = (image.width()?, image.height()?);
    Ok(Some(Image::from_premultiplied(width, height, pixels)))
}

fn pixels<const CHANNELS: usize>(
    data: &[u8],
    premultiplied: impl Fn(&[u8; CHANNELS]) -> [u8; 4],
) -> Vec<u8> {
    let (stored, _) = data.as_chunks::<CHANNELS>();
    stored.iter().flat_map(premultiplied).collect()
}
