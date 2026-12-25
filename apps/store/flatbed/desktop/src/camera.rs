use std::sync::mpsc::{self, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use image::{DynamicImage, GrayImage, RgbImage};
use jpeg_decoder::PixelFormat;
use luft_app::camera::{Camera, Frame, Request};
use luft_app::{Commands, Empty};
use sabine::{CommandRequest, CommandResponse, CommandResult, SabineWindow};

use crate::document::{self, Kind, Source};
use crate::imaging::{self, Origin, Quad};

const REQUEST: Request = Request {
    app_name: "Flatbed",
    app_id: crate::APP_ID,
    size: (3840, 2160),
    largest: (4096, 3072),
};

const LOOK_EVERY: Duration = Duration::from_millis(90);

const LOOK_SIDE: u16 = 480;

struct Live {
    camera: Camera,
    latest: Option<Arc<Frame>>,
    page: Arc<Mutex<Option<Quad>>>,
    looker: SyncSender<Arc<Frame>>,
    looked: Instant,
}

static LIVE: Mutex<Option<Live>> = Mutex::new(None);

async fn open(Empty {}: Empty) -> Result<bool, String> {
    let Some(camera) = Camera::open(REQUEST).await? else {
        return Ok(false);
    };
    let page = Arc::default();
    let looker = looker(Arc::clone(&page)).map_err(|error| error.to_string())?;
    *LIVE.lock().expect("camera lock") = Some(Live {
        camera,
        latest: None,
        page,
        looker,
        looked: Instant::now() - LOOK_EVERY,
    });
    Ok(true)
}

fn close(Empty {}: Empty) -> Result<(), String> {
    LIVE.lock().expect("camera lock").take();
    Ok(())
}

fn pixels(frame: &Frame) -> Option<RgbImage> {
    if frame.is_jpeg() {
        return document::decode(frame.pixels()).ok();
    }
    let (width, height) = frame.size();
    let rgba = frame.pixels();
    Some(RgbImage::from_fn(width, height, |x, y| {
        let at = ((y * width + x) * 4) as usize;
        image::Rgb([rgba[at], rgba[at + 1], rgba[at + 2]])
    }))
}

/// The frame small enough to look for a page in. A JPEG is decoded straight
/// to that size, which costs far less than decoding all of it.
fn glance(frame: &Frame) -> Option<RgbImage> {
    if !frame.is_jpeg() {
        return pixels(frame);
    }
    let mut decoder = jpeg_decoder::Decoder::new(frame.pixels());
    decoder.scale(LOOK_SIDE, LOOK_SIDE).ok()?;
    let decoded = decoder.decode().ok()?;
    let info = decoder.info()?;
    let (width, height) = (u32::from(info.width), u32::from(info.height));
    match info.pixel_format {
        PixelFormat::L8 => GrayImage::from_raw(width, height, decoded)
            .map(|grey| DynamicImage::ImageLuma8(grey).into_rgb8()),
        _ => RgbImage::from_raw(width, height, decoded),
    }
}

/// A thread that looks for the page in the frames it's handed, one at a time,
/// for as long as the camera is open.
fn looker(page: Arc<Mutex<Option<Quad>>>) -> std::io::Result<SyncSender<Arc<Frame>>> {
    let (sender, frames) = mpsc::sync_channel::<Arc<Frame>>(0);
    std::thread::Builder::new()
        .name("look".into())
        .spawn(move || {
            for frame in frames {
                let found = glance(&frame)
                    .and_then(|picture| imaging::find_page(&imaging::small_grey(&picture)));
                *page.lock().expect("page lock") = found;
            }
        })?;
    Ok(sender)
}

fn frame(_: CommandRequest) -> CommandResult {
    let mut live = LIVE.lock().expect("camera lock");
    let Some(live) = live.as_mut() else {
        return Ok(CommandResponse::bytes(Vec::new()));
    };
    let Some(frame) = live.camera.take_frame() else {
        return Ok(CommandResponse::bytes(Vec::new()));
    };
    let frame = Arc::new(frame);
    if live.looked.elapsed() >= LOOK_EVERY && live.looker.try_send(Arc::clone(&frame)).is_ok() {
        live.looked = Instant::now();
    }
    let page = *live.page.lock().expect("page lock");
    let corners = page.map_or([f32::NAN; 8], |Quad(corners)| {
        corners.as_flattened().try_into().expect("eight numbers")
    });
    let mut bytes: Vec<u8> = corners
        .iter()
        .flat_map(|value| value.to_le_bytes())
        .collect();
    bytes.extend_from_slice(frame.as_bytes());
    live.latest = Some(frame);
    Ok(CommandResponse::bytes(bytes))
}

async fn capture(Empty {}: Empty) -> Result<String, String> {
    let frame = LIVE
        .lock()
        .expect("camera lock")
        .as_mut()
        .and_then(|live| live.latest.take())
        .ok_or("The camera hasn't shown anything yet")?;
    let source = if frame.is_jpeg() {
        Source::Encoded {
            bytes: frame.pixels().to_vec(),
            kind: Kind::Jpeg,
        }
    } else {
        Source::Pixels(pixels(&frame).ok_or("The camera's picture couldn't be read")?)
    };
    tokio::task::spawn_blocking(move || document::add(source, Origin::Camera, None))
        .await
        .map_err(|error| error.to_string())?
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command_async("camera_open", open)
        .command("camera_close", close)
        .command_async("camera_capture", capture)
        .bridge_handler("camera_frame", frame)
}
