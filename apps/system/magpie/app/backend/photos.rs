use std::cell::RefCell;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use adler::{App, Image, State, Type, command};
use magpie_lib::photo::{
    self, Animation, Drawing, ImageDetails, Opened, Pixels, Playing, WallpaperStyle,
};
use serde::Serialize;

/// The most pixels along a side that every graphics card shows at once.
const LARGEST: u32 = 16384;
/// How far the parts of a larger picture reach over each other, which hides their seams.
const SEAM: u32 = 64;

/// The photos that are open, by the numbers the interface gave them.
#[derive(Default)]
pub struct Photos(RefCell<HashMap<u32, Open>>);

struct Open {
    /// Nobody waits for it any more.
    left: Arc<AtomicBool>,
    parts: usize,
    shows: Shows,
}

enum Shows {
    Picture,
    Moving(Animation, Option<Playing>),
    Drawing(Arc<Drawing>),
}

/// A part of a photo, which an image with the source `frame:<name>` shows.
#[derive(Serialize, Type)]
pub struct Part {
    name: String,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
}

#[derive(Serialize, Type)]
pub struct Photo {
    width: f32,
    height: f32,
    parts: Vec<Part>,
    moving: bool,
    drawing: bool,
}

fn name(id: u32, part: usize) -> String {
    format!("photo/{id}/{part}")
}

/// Cuts a picture into parts that the graphics card takes.
fn cut(id: u32, pixels: Pixels) -> Vec<(Part, Image)> {
    let Pixels {
        width,
        height,
        rgba,
    } = pixels;
    if width <= LARGEST && height <= LARGEST {
        let part = Part {
            name: name(id, 0),
            x: 0,
            y: 0,
            width,
            height,
        };
        return vec![(part, Image::from_premultiplied(width, height, rgba))];
    }
    let step = (LARGEST - SEAM) as usize;
    let mut parts = Vec::new();
    for y in (0..height).step_by(step) {
        for x in (0..width).step_by(step) {
            let (wide, tall) = (LARGEST.min(width - x), LARGEST.min(height - y));
            let mut cut = Vec::with_capacity(wide as usize * tall as usize * 4);
            for row in y..y + tall {
                let from = (row as usize * width as usize + x as usize) * 4;
                cut.extend_from_slice(&rgba[from..from + wide as usize * 4]);
            }
            let part = Part {
                name: name(id, parts.len()),
                x,
                y,
                width: wide,
                height: tall,
            };
            parts.push((part, Image::from_premultiplied(wide, tall, cut)));
        }
    }
    parts
}

fn image(pixels: Pixels) -> Image {
    Image::from_premultiplied(pixels.width, pixels.height, pixels.rgba)
}

/// Opens a photo under a number, until [`close_photo`]. `longest` is how many pixels of the screen it
/// gets along its longer side, for the ones drawn at any size. Nothing when it was closed meanwhile.
#[command]
pub async fn open_photo(
    app: App,
    photos: State<Photos>,
    id: u32,
    path: PathBuf,
    longest: f32,
) -> Result<Option<Photo>, String> {
    let left = Arc::new(AtomicBool::new(false));
    let waiting = Open {
        left: left.clone(),
        parts: 0,
        shows: Shows::Picture,
    };
    photos.0.borrow_mut().insert(id, waiting);
    let gone = left.clone();
    let opened = adler::blocking(move || {
        if gone.load(Ordering::Relaxed) {
            return Ok(None);
        }
        Ok::<_, String>(Some(match photo::open(&path)? {
            Opened::Picture(pixels) => {
                let size = (pixels.width as f32, pixels.height as f32);
                (size, cut(id, pixels), Shows::Picture)
            }
            Opened::Moving(pixels, animation) => {
                let size = (pixels.width as f32, pixels.height as f32);
                (size, cut(id, pixels), Shows::Moving(animation, None))
            }
            Opened::Drawing(drawing) => {
                let size = (drawing.width, drawing.height);
                let parts = cut(id, drawing.render(longest)?);
                (size, parts, Shows::Drawing(Arc::new(drawing)))
            }
        }))
    })
    .await;
    if left.load(Ordering::Relaxed) {
        return Ok(None);
    }
    let Some(((width, height), parts, shows)) = opened? else {
        return Ok(None);
    };
    let opened = Photo {
        width,
        height,
        moving: matches!(shows, Shows::Moving(..)),
        drawing: matches!(shows, Shows::Drawing(_)),
        parts: parts
            .into_iter()
            .map(|(part, image)| {
                app.frame(part.name.clone(), Some(image));
                part
            })
            .collect(),
    };
    if let Some(open) = photos.0.borrow_mut().get_mut(&id) {
        open.parts = opened.parts.len();
        open.shows = shows;
    }
    Ok(Some(opened))
}

/// Draws a photo that is sharp at any size again, with this many pixels along its longer side.
#[command]
pub async fn draw_photo(
    app: App,
    photos: State<Photos>,
    id: u32,
    longest: f32,
) -> Result<(), String> {
    let found = photos
        .0
        .borrow()
        .get(&id)
        .and_then(|open| match &open.shows {
            Shows::Drawing(drawing) => Some((drawing.clone(), open.left.clone())),
            _ => None,
        });
    let Some((drawing, left)) = found else {
        return Ok(());
    };
    let drawn = adler::blocking(move || drawing.render(longest).map(image)).await?;
    if !left.load(Ordering::Relaxed) {
        app.frame(name(id, 0), Some(drawn));
    }
    Ok(())
}

/// Lets an animated photo move, or stops it where it is.
#[command]
pub fn move_photo(app: App, photos: State<Photos>, id: u32, on: bool) {
    if let Some(Open {
        shows: Shows::Moving(animation, playing),
        ..
    }) = photos.0.borrow_mut().get_mut(&id)
    {
        *playing =
            on.then(|| animation.play(move |pixels| app.frame(name(id, 0), Some(image(pixels)))));
    }
}

#[command]
pub fn close_photo(app: App, photos: State<Photos>, id: u32) {
    if let Some(open) = photos.0.borrow_mut().remove(&id) {
        open.left.store(true, Ordering::Relaxed);
        drop(open.shows);
        for part in 0..open.parts {
            app.frame(name(id, part), None);
        }
    }
}

#[command]
pub async fn photo_details(path: PathBuf) -> ImageDetails {
    adler::blocking(move || photo::details(&path)).await
}

/// A PNG file of the photo, for copying and printing it.
#[command]
pub async fn photo_as_png(path: PathBuf) -> Result<PathBuf, String> {
    adler::blocking(move || photo::as_png(&path)).await
}

/// Puts a photo on the desktop, for the light or dark style the person uses now.
#[command]
pub async fn set_wallpaper(path: PathBuf) -> Result<WallpaperStyle, String> {
    adler::blocking(move || photo::set_wallpaper(&path)).await
}
