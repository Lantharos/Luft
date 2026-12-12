//! One machine's screen on one native surface: frames from QEMU go to the
//! surface as they are, one per frame the desktop draws, and only while the
//! surface can be seen; keys and the pointer go back to the machine.

use std::os::fd::AsFd;

use futures_util::StreamExt;
use luft_app::Events;
use sabine::{
    Damage, DmabufPlane, NativeSurface, SurfaceBuffer, SurfaceDmabuf, SurfaceEvent, SurfaceShm,
};
use tokio::sync::{mpsc, oneshot};
use zbus::{Connection, MessageStream};

use super::cursor;
use super::input::{Input, Size};
use super::pixels::{Canvas, drm_format, opaque};
use super::qemu::{Display, Dmabuf, Frame, Rect};
use crate::events::{DISPLAY, DisplayChange, DisplayEvent};

/// The size the page would like the machine's screen to be.
pub struct Fit {
    pub width: u32,
    pub height: u32,
    pub scale: f64,
}

/// Passes the surface's events on from a thread of their own, which ends
/// with the surface or once nobody listens.
fn follow(surface: NativeSurface) -> mpsc::UnboundedReceiver<SurfaceEvent> {
    let (events, followed) = mpsc::unbounded_channel();
    std::thread::spawn(move || {
        loop {
            let event = surface.recv();
            let closed = event == SurfaceEvent::Closed;
            if events.send(event).is_err() || closed {
                return;
            }
        }
    });
    followed
}

enum Screen {
    Shared(SurfaceBuffer),
    Copied {
        canvas: Canvas,
        format: u32,
        buffer: SurfaceBuffer,
    },
}

fn import(surface: &NativeSurface, dmabuf: &Dmabuf) -> std::io::Result<SurfaceBuffer> {
    let planes: Vec<DmabufPlane> = dmabuf
        .planes
        .iter()
        .map(|plane| DmabufPlane {
            fd: plane.fd.as_fd(),
            offset: plane.offset,
            stride: plane.stride,
        })
        .collect();
    surface.import_dmabuf(SurfaceDmabuf {
        width: dmabuf.width,
        height: dmabuf.height,
        format: opaque(dmabuf.fourcc),
        modifier: dmabuf.modifier,
        y_inverted: dmabuf.y_inverted,
        planes: &planes,
    })
}

fn union(damage: Option<Damage>, rect: Rect) -> Damage {
    let Some(damage) = damage else {
        return Damage {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
        };
    };
    if damage == Damage::ALL {
        return damage;
    }
    let left = damage.x.min(rect.x);
    let top = damage.y.min(rect.y);
    let right = (damage.x + damage.width).max(rect.x + rect.width);
    let bottom = (damage.y + damage.height).max(rect.y + rect.height);
    Damage {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
    }
}

struct Session {
    id: String,
    surface: NativeSurface,
    events: Events,
    display: Display,
    input: Input,
    frames: mpsc::UnboundedSender<Frame>,
    listener: Option<Connection>,
    screen: Option<Screen>,
    damage: Option<Damage>,
    waiting: bool,
    drawn: Option<oneshot::Sender<()>>,
    visible: bool,
    pointer_shown: bool,
}

enum Wake {
    Surface(SurfaceEvent),
    Frame(Frame),
    Fit(Fit),
    Absolute(bool),
    Ended,
}

pub async fn run(
    id: String,
    surface: NativeSurface,
    display: Display,
    events: Events,
    mut fits: mpsc::UnboundedReceiver<Fit>,
) {
    let mut surface_events = follow(surface.clone());
    let absolute = display.mouse.is_absolute().await.unwrap_or(true);
    let mut absolutes = display.mouse.receive_is_absolute_changed().await;
    let mut bus = MessageStream::from(display.console.inner().connection());
    let (frames, mut incoming) = mpsc::unbounded_channel();
    let mut session = Session {
        id,
        input: Input::new(display.keyboard.clone(), display.mouse.clone(), absolute),
        surface,
        events,
        display,
        frames,
        listener: None,
        screen: None,
        damage: None,
        waiting: false,
        drawn: None,
        visible: false,
        pointer_shown: true,
    };
    session.tell(DisplayChange::Absolute { absolute });
    loop {
        let wake = tokio::select! {
            event = surface_events.recv() => match event {
                Some(SurfaceEvent::Closed) | None => Wake::Ended,
                Some(event) => Wake::Surface(event),
            },
            Some(frame) = incoming.recv() => Wake::Frame(frame),
            Some(fit) = fits.recv() => Wake::Fit(fit),
            Some(change) = absolutes.next() => Wake::Absolute(change.get().await.unwrap_or(true)),
            message = bus.next() => match message {
                Some(Ok(_)) => continue,
                _ => Wake::Ended,
            },
        };
        let going = match wake {
            Wake::Surface(event) => match session.surface_event(event).await {
                Ok(()) => true,
                Err(error) => {
                    eprintln!("terrarium: the machine stopped listening: {error}");
                    false
                }
            },
            Wake::Frame(frame) => {
                session.frame(frame);
                true
            }
            Wake::Fit(fit) => {
                session.fit(fit).await;
                true
            }
            Wake::Absolute(absolute) => {
                session.input.absolute = absolute;
                session.tell(DisplayChange::Absolute { absolute });
                true
            }
            Wake::Ended => false,
        };
        if !going {
            break;
        }
        session.present();
    }
    session.tell(DisplayChange::Ended);
}

impl Session {
    fn tell(&self, change: DisplayChange) {
        self.events.emit(
            DISPLAY,
            DisplayEvent {
                display: self.id.clone(),
                change,
            },
        );
    }

    async fn surface_event(&mut self, event: SurfaceEvent) -> zbus::Result<()> {
        match event {
            SurfaceEvent::Resized { width, height, .. } => {
                self.input.surface = Size { width, height };
            }
            SurfaceEvent::Visible(visible) => self.show(visible).await?,
            SurfaceEvent::Frame { .. } => {
                self.waiting = false;
                self.present();
                if let Some(drawn) = self.drawn.take() {
                    let _ = drawn.send(());
                }
            }
            SurfaceEvent::Failed { id, message } => {
                eprintln!("terrarium: the window couldn't show the machine's screen: {message}");
                self.waiting = false;
                if self.buffer().is_some_and(|buffer| buffer.id() != id) {
                    self.damage = Some(Damage::ALL);
                    self.present();
                }
            }
            SurfaceEvent::Focus(false) => self.input.release_all().await?,
            SurfaceEvent::Key { code, pressed } => {
                if self.input.key(code, pressed).await? {
                    self.input.release_all().await?;
                    let _ = self.surface.unlock_pointer();
                    let _ = self.surface.release_focus();
                }
            }
            SurfaceEvent::PointerMotion { x, y } => self.input.moved_to(x, y).await?,
            SurfaceEvent::PointerRelative { dx, dy } => self.input.moved_by(dx, dy).await?,
            SurfaceEvent::PointerButton { code, pressed } => {
                self.input.button(code, pressed).await?;
            }
            SurfaceEvent::Scroll(delta) => self.input.scroll(delta).await?,
            _ => {}
        }
        Ok(())
    }

    /// Listens to the screen only while it can be seen, so a hidden window
    /// costs the machine nothing.
    async fn show(&mut self, visible: bool) -> zbus::Result<()> {
        self.visible = visible;
        if visible {
            if self.listener.is_none() {
                self.listener = Some(self.display.listen(self.frames.clone()).await?);
            }
            return Ok(());
        }
        self.listener = None;
        self.screen = None;
        self.damage = None;
        self.waiting = false;
        self.let_draw();
        Ok(())
    }

    fn let_draw(&mut self) {
        if let Some(drawn) = self.drawn.take() {
            let _ = drawn.send(());
        }
    }

    fn resized(&mut self, width: u32, height: u32) {
        if (self.input.guest.width, self.input.guest.height) != (width, height) {
            self.input.guest = Size { width, height };
            self.tell(DisplayChange::Size { width, height });
        }
        self.damage = Some(Damage::ALL);
    }

    fn frame(&mut self, frame: Frame) {
        match frame {
            Frame::Dmabuf(dmabuf) => {
                let imported = import(&self.surface, &dmabuf);
                self.adopt(imported.map(Screen::Shared), dmabuf.width, dmabuf.height);
            }
            Frame::Mapped {
                fd,
                offset,
                width,
                height,
                stride,
                format,
            } => {
                let Some(format) = drm_format(format) else {
                    return;
                };
                let imported = self.surface.import_shm(SurfaceShm {
                    fd: fd.as_fd(),
                    offset,
                    width,
                    height,
                    stride,
                    format,
                });
                self.adopt(imported.map(Screen::Shared), width, height);
            }
            Frame::Pixels {
                width,
                height,
                stride,
                format,
                data,
            } => self.copy_screen(width, height, stride, format, &data),
            Frame::PixelsChanged {
                rect, stride, data, ..
            } => {
                if let Some(Screen::Copied { canvas, .. }) = &mut self.screen {
                    canvas.draw(rect, stride, &data);
                    self.damage = Some(union(self.damage, rect));
                }
            }
            Frame::Changed { rect, drawn } => {
                self.let_draw();
                self.drawn = drawn;
                self.damage = Some(union(self.damage, rect));
            }
            Frame::Disabled => {
                self.screen = None;
            }
            Frame::Cursor {
                width,
                height,
                hot_x,
                hot_y,
                data,
            } => {
                if let Some(cursor) = cursor::picture(width, height, hot_x, hot_y, &data) {
                    self.tell(DisplayChange::Cursor(cursor));
                }
            }
            Frame::Pointer { x, y, shown } => {
                if !self.input.absolute || shown != self.pointer_shown {
                    self.pointer_shown = shown;
                    self.tell(DisplayChange::Pointer { x, y, shown });
                }
            }
        }
    }

    fn adopt(&mut self, screen: std::io::Result<Screen>, width: u32, height: u32) {
        match screen {
            Ok(screen) => {
                self.screen = Some(screen);
                self.resized(width, height);
            }
            Err(error) => {
                eprintln!("terrarium: the window can't take the machine's screen: {error}")
            }
        }
    }

    fn copy_screen(&mut self, width: u32, height: u32, stride: u32, format: u32, data: &[u8]) {
        let Some(format) = drm_format(format) else {
            return;
        };
        let full = Rect {
            x: 0,
            y: 0,
            width: width as i32,
            height: height as i32,
        };
        if let Some(Screen::Copied {
            canvas,
            format: shown,
            ..
        }) = &mut self.screen
            && canvas.fits(width, height)
            && *shown == format
        {
            canvas.draw(full, stride, data);
            self.damage = Some(Damage::ALL);
            return;
        }
        let screen = Canvas::new(width, height).and_then(|mut canvas| {
            canvas.draw(full, stride, data);
            let buffer = canvas.import(&self.surface, format)?;
            Ok(Screen::Copied {
                canvas,
                format,
                buffer,
            })
        });
        self.adopt(screen, width, height);
    }

    async fn fit(&mut self, fit: Fit) {
        const MILLIMETRES_PER_INCH: f64 = 25.4;
        const CSS_DPI: f64 = 96.0;
        let millimetres =
            |pixels: u32| (f64::from(pixels) / fit.scale / CSS_DPI * MILLIMETRES_PER_INCH) as u16;
        let asked = self
            .display
            .console
            .set_ui_info(
                millimetres(fit.width),
                millimetres(fit.height),
                0,
                0,
                fit.width,
                fit.height,
            )
            .await;
        if let Err(error) = asked {
            eprintln!("terrarium: couldn't ask the machine to fit the window: {error}");
        }
    }

    fn buffer(&self) -> Option<&SurfaceBuffer> {
        match self.screen.as_ref()? {
            Screen::Shared(buffer) | Screen::Copied { buffer, .. } => Some(buffer),
        }
    }

    /// Shows what changed, once the desktop drew the last frame; without a
    /// window to show it in, lets QEMU carry on drawing straight away.
    fn present(&mut self) {
        if self.waiting && self.visible {
            return;
        }
        let (true, Some(buffer), Some(damage)) = (self.visible, self.buffer(), self.damage) else {
            self.let_draw();
            return;
        };
        match self.surface.present(buffer, &[damage]) {
            Ok(()) => {
                self.damage = None;
                self.waiting = true;
            }
            Err(error) => eprintln!("terrarium: couldn't show the machine's screen: {error}"),
        }
    }
}
