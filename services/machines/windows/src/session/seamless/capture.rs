//! Each window's pictures, captured by Windows.Graphics.Capture and copied
//! into two pictures' room of the shared memory whenever the helper wants
//! one. Only what changed since a picture was last written is copied into
//! it. A window nobody wants pictures of for a while stops being captured,
//! so hidden and minimized windows cost nothing.

use std::collections::HashMap;
use std::io;
use std::sync::{Arc, LazyLock, Mutex, OnceLock};
use std::time::{Duration, Instant};

use luft_machines::seamless::{FromGuest, Rect};
use windows::Foundation::TypedEventHandler;
use windows::Graphics::Capture::{
    Direct3D11CaptureFrame, Direct3D11CaptureFramePool, GraphicsCaptureDirtyRegionMode,
    GraphicsCaptureItem, GraphicsCaptureSession,
};
use windows::Graphics::DirectX::DirectXPixelFormat;
use windows::Graphics::SizeInt32;
use windows::UI::WindowId;

use super::graphics::{Graphics, Staging, Target};
use super::memory::Memory;
use super::{Task, post};
use crate::damage::Damage;
use crate::room::Room;

const PICTURES: usize = 2;
const BUFFERS: i32 = 2;
const IDLE: Duration = Duration::from_secs(1);

pub struct Shared {
    pub graphics: Graphics,
    pub memory: Memory,
    room: Mutex<Room>,
}

static SHARED: OnceLock<Shared> = OnceLock::new();
static CAPTURES: LazyLock<Mutex<HashMap<u64, Arc<Mutex<Capture>>>>> = LazyLock::new(Mutex::default);

pub fn share(graphics: Graphics, memory: Memory) {
    let room = Mutex::new(Room::new(memory.size));
    let _ = SHARED.set(Shared {
        graphics,
        memory,
        room,
    });
}

fn shared() -> &'static Shared {
    SHARED.get().expect("shared before capturing")
}

struct Picture {
    offset: u64,
    length: u64,
    width: u32,
    height: u32,
    shown: bool,
    damage: Damage,
}

struct Running {
    pool: Direct3D11CaptureFramePool,
    session: GraphicsCaptureSession,
    size: SizeInt32,
}

impl Running {
    fn close(self) {
        let _ = self.session.Close();
        let _ = self.pool.Close();
    }
}

struct Held {
    frame: Direct3D11CaptureFrame,
    width: u32,
    height: u32,
}

pub struct Capture {
    id: u64,
    window: u64,
    running: Option<Running>,
    held: Option<Held>,
    wanted: bool,
    stopping: bool,
    fresh: bool,
    since: Instant,
    pictures: Vec<Picture>,
    pending: Damage,
    staging: Option<Staging>,
}

fn capture(id: u64) -> Option<Arc<Mutex<Capture>>> {
    CAPTURES.lock().unwrap().get(&id).cloned()
}

pub fn show(id: u64) {
    CAPTURES.lock().unwrap().insert(
        id,
        Arc::new(Mutex::new(Capture {
            id,
            window: id,
            running: None,
            held: None,
            wanted: false,
            stopping: false,
            fresh: true,
            since: Instant::now(),
            pictures: Vec::new(),
            pending: Damage::default(),
            staging: None,
        })),
    );
}

pub fn hide(id: u64) {
    let Some(capture) = CAPTURES.lock().unwrap().remove(&id) else {
        return;
    };
    let running = {
        let mut capture = capture.lock().unwrap();
        let mut room = shared().room.lock().unwrap();
        for picture in capture.pictures.drain(..) {
            room.give(picture.offset, picture.length);
        }
        capture.held = None;
        capture.running.take()
    };
    if let Some(running) = running {
        running.close();
    }
}

fn begin(capture: &Arc<Mutex<Capture>>) -> windows::core::Result<Running> {
    let window = capture.lock().unwrap().window;
    let item = GraphicsCaptureItem::TryCreateFromWindowId(WindowId { Value: window })?;
    let size = item.Size()?;
    let pool = Direct3D11CaptureFramePool::CreateFreeThreaded(
        &shared().graphics.winrt,
        DirectXPixelFormat::B8G8R8A8UIntNormalized,
        BUFFERS,
        size,
    )?;
    let session = pool.CreateCaptureSession(&item)?;
    let _ = session.SetIsBorderRequired(false);
    let _ = session.SetIsCursorCaptureEnabled(false);
    let _ = session.SetDirtyRegionMode(GraphicsCaptureDirtyRegionMode::ReportOnly);
    let weak = Arc::downgrade(capture);
    pool.FrameArrived(&TypedEventHandler::new(move |_, _| {
        if let Some(capture) = weak.upgrade() {
            capture.lock().unwrap().arrived();
        }
        Ok(())
    }))?;
    session.StartCapture()?;
    Ok(Running {
        pool,
        session,
        size,
    })
}

/// Starts capturing a window again, on the thread that runs the shell's events.
pub fn start(id: u64) {
    let Some(capture) = capture(id) else {
        return;
    };
    if capture.lock().unwrap().running.is_some() {
        return;
    }
    match begin(&capture) {
        Ok(running) => {
            let mut capture = capture.lock().unwrap();
            capture.fresh = true;
            capture.stopping = false;
            capture.running = Some(running);
        }
        Err(error) => eprintln!("Window {id} can't be captured: {error}"),
    }
}

pub fn stop(id: u64) {
    let Some(capture) = capture(id) else {
        return;
    };
    let running = {
        let mut capture = capture.lock().unwrap();
        if !capture.stopping {
            return;
        }
        capture.stopping = false;
        capture.held = None;
        capture.running.take()
    };
    if let Some(running) = running {
        running.close();
    }
}

pub fn want(id: u64) -> io::Result<()> {
    let Some(capture) = capture(id) else {
        return Ok(());
    };
    let mut capture = capture.lock().unwrap();
    capture.wanted = true;
    capture.stopping = false;
    if capture.running.is_none() {
        post(Task::Start(id));
        return Ok(());
    }
    capture.deliver()
}

pub fn release(id: u64, offset: u64) -> io::Result<()> {
    let Some(capture) = capture(id) else {
        return Ok(());
    };
    let mut capture = capture.lock().unwrap();
    if let Some(picture) = capture
        .pictures
        .iter_mut()
        .find(|picture| picture.offset == offset)
    {
        picture.shown = false;
    }
    capture.deliver()
}

fn rect(rect: windows::Graphics::RectInt32) -> Rect {
    Rect {
        x: rect.X,
        y: rect.Y,
        width: rect.Width,
        height: rect.Height,
    }
}

impl Capture {
    fn latest(&mut self) -> Option<Direct3D11CaptureFrame> {
        let pool = &self.running.as_ref()?.pool;
        let mut latest = None;
        while let Ok(frame) = pool.TryGetNextFrame() {
            latest = Some(frame);
        }
        latest
    }

    fn arrived(&mut self) {
        let Some(frame) = self.latest() else {
            return;
        };
        let (Ok(content), Ok(description)) = (
            frame.ContentSize(),
            frame.Surface().and_then(|surface| surface.Description()),
        ) else {
            return;
        };
        let width = content.Width.min(description.Width).max(1) as u32;
        let height = content.Height.min(description.Height).max(1) as u32;
        let running = self.running.as_mut().expect("frames come while running");
        let resized = content != running.size;
        if resized {
            running.size = content;
            let _ = running.pool.Recreate(
                &shared().graphics.winrt,
                DirectXPixelFormat::B8G8R8A8UIntNormalized,
                BUFFERS,
                content,
            );
        }
        let mut damage = Damage::default();
        let regions = frame
            .DirtyRegions()
            .ok()
            .filter(|regions| regions.Size().is_ok_and(|count| count > 0));
        match regions {
            Some(regions) if !self.fresh && !resized => {
                for region in &regions {
                    damage.add(rect(region));
                }
            }
            _ => damage.everything(width, height),
        }
        self.fresh = false;
        self.pending.join(&damage);
        for picture in &mut self.pictures {
            picture.damage.join(&damage);
        }
        self.held = Some(Held {
            frame,
            width,
            height,
        });
        if self.wanted {
            if let Err(error) = self.deliver() {
                eprintln!("Window {} couldn't be copied: {error}", self.id);
            }
        } else if self.since.elapsed() > IDLE && !self.stopping {
            self.stopping = true;
            post(Task::Stop(self.id));
        }
    }

    fn picture(&mut self, width: u32, height: u32) -> Option<usize> {
        let mut room = shared().room.lock().unwrap();
        self.pictures.retain(|picture| {
            let keep = picture.shown || (picture.width == width && picture.height == height);
            if !keep {
                room.give(picture.offset, picture.length);
            }
            keep
        });
        if let Some(free) = self.pictures.iter().position(|picture| !picture.shown) {
            return Some(free);
        }
        let fitting = self
            .pictures
            .iter()
            .filter(|picture| picture.width == width && picture.height == height)
            .count();
        if fitting >= PICTURES {
            return None;
        }
        let length = u64::from(width) * 4 * u64::from(height);
        let offset = room.take(length)?;
        let mut damage = Damage::default();
        damage.everything(width, height);
        self.pictures.push(Picture {
            offset,
            length,
            width,
            height,
            shown: false,
            damage,
        });
        Some(self.pictures.len() - 1)
    }

    fn deliver(&mut self) -> io::Result<()> {
        let Some((width, height)) = self.held.as_ref().map(|held| (held.width, held.height)) else {
            return Ok(());
        };
        if !self.wanted {
            return Ok(());
        }
        let Some(index) = self.picture(width, height) else {
            return Ok(());
        };
        let held = self.held.take().expect("checked above");
        let shared = shared();
        let picture = &mut self.pictures[index];
        let rects = picture.damage.take(width, height);
        let stride = width as usize * 4;
        shared.graphics.copy(
            &held.frame.Surface()?,
            &mut self.staging,
            &rects,
            Target {
                bytes: shared.memory.bytes(picture.offset, picture.length),
                stride,
            },
        )?;
        picture.shown = true;
        let offset = picture.offset;
        self.wanted = false;
        self.since = Instant::now();
        super::say(&FromGuest::Frame {
            id: self.id,
            offset,
            width,
            height,
            stride: stride as u32,
            damage: self.pending.take(width, height),
        });
        Ok(())
    }
}
