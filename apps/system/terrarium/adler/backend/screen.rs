//! The screen of the machine a window shows: what QEMU draws goes to the window as it is, one
//! picture for every one the window shows, and only while it can be seen.

use std::time::Duration;

use adler::{
    Image, Region, ScreenBuffer, ScreenChange, ScreenCursor, ScreenEvent, ScreenMemory,
    ScreenPicture, ScreenPlane, ScreenUpdate,
};
use futures_util::StreamExt;
use luft_machines::client;
use serde::Serialize;
use terrarium_lib::display::{
    Canvas, Display, Dmabuf, Frame, Input, Plane, Rect, drm_format, opaque, premultiplied_rgba,
};
use tokio::sync::{mpsc, oneshot};
use tokio::time::{Instant, sleep_until};
use zbus::proxy::PropertyStream;
use zbus::{Connection, MessageStream};

use crate::Sender;

/// The number the window's one screen goes by.
const SCREEN: u32 = 0;
const CURSOR: &str = "terrarium.cursor";
const SETTLES_IN: Duration = Duration::from_millis(250);
const SMALLEST: (u32, u32) = (1024, 640);
const MILLIMETRES_PER_INCH: f32 = 25.4;
const DPI: f32 = 96.0;

#[derive(Serialize)]
struct Size {
    width: u32,
    height: u32,
}

/// Where a machine that moves its own pointer draws it, in its pixels.
#[derive(Serialize)]
struct Pointer {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

#[derive(Clone, Copy)]
struct Room {
    width: u32,
    height: u32,
    scale: f32,
}

#[derive(Default)]
struct View {
    room: Option<Room>,
    visible: bool,
}

pub struct Stage(mpsc::UnboundedSender<Option<String>>);

impl Stage {
    pub fn start(out: Sender) -> Self {
        let (ask, asked) = mpsc::unbounded_channel();
        luft_app::spawn(run(out, asked));
        Self(ask)
    }

    /// Shows a machine in the window's screen, or nothing.
    pub fn show(&self, machine: Option<String>) {
        let _ = self.0.send(machine);
    }
}

pub fn hold(out: &Sender) {
    change(out, ScreenChange::Hold);
}

fn change(out: &Sender, change: ScreenChange) {
    out.screen(ScreenUpdate {
        screen: SCREEN,
        change,
    });
}

enum Wake {
    Frame(Frame),
    Fit,
    AbsoluteChanged,
    Ended,
}

enum Happened {
    Asked(Option<String>),
    Seen(ScreenEvent),
    Woke(Wake),
}

async fn run(out: Sender, mut asked: mpsc::UnboundedReceiver<Option<String>>) {
    let events = out.screen_events();
    let mut view = View::default();
    let mut shown: Option<Session> = None;
    loop {
        let happened = tokio::select! {
            ask = asked.recv() => match ask {
                Some(machine) => Happened::Asked(machine),
                None => return,
            },
            Ok((_, event)) = events.recv() => Happened::Seen(event),
            wake = async { shown.as_mut().expect("a shown machine").wake().await }, if shown.is_some() => Happened::Woke(wake),
        };
        let result = match happened {
            Happened::Asked(machine) => {
                if shown.take().is_some() {
                    clear(&out);
                }
                match machine {
                    Some(machine) => open(&out, &machine, &view).await.map(|session| {
                        shown = Some(session);
                        true
                    }),
                    None => Ok(true),
                }
            }
            Happened::Seen(event) => {
                let mut event = event;
                let mut result = Ok(true);
                while let Ok((_, next)) = events.try_recv() {
                    let passed = std::mem::replace(&mut event, next);
                    let outdated = matches!(
                        (passed, next),
                        (ScreenEvent::Moved(_), ScreenEvent::Moved(_))
                    );
                    if !outdated && result.is_ok() {
                        result = seen(&mut view, shown.as_mut(), passed).await;
                    }
                }
                if result.is_ok() {
                    result = seen(&mut view, shown.as_mut(), event).await;
                }
                result
            }
            Happened::Woke(wake) => {
                shown
                    .as_mut()
                    .expect("a machine that woke")
                    .woke(wake, &view)
                    .await
            }
        };
        let going = result.unwrap_or_else(|error| {
            eprintln!("Terrarium lost the machine's screen: {error}");
            false
        });
        if !going {
            shown = None;
            clear(&out);
            out.send("terrarium.ended", &());
        }
    }
}

fn clear(out: &Sender) {
    change(out, ScreenChange::LetGo);
    change(out, ScreenChange::Shown(None));
    change(out, ScreenChange::Moves(false));
    out.send("terrarium.screen", &None::<Size>);
    out.send("terrarium.pointer", &None::<Pointer>);
}

async fn open(out: &Sender, machine: &str, view: &View) -> Result<Session, zbus::Error> {
    let socket = client::open_display(machine)
        .await
        .map_err(|refused| zbus::Error::Failure(refused.to_string()))?;
    let display = Display::connect(socket).await?;
    let absolutes = display.mouse.receive_is_absolute_changed().await;
    let absolute = display.mouse.is_absolute().await.unwrap_or(true);
    let (frames, incoming) = mpsc::unbounded_channel();
    let mut session = Session {
        out: out.clone(),
        input: Input::new(&display),
        bus: MessageStream::from(display.console.inner().connection()),
        display,
        frames,
        incoming,
        absolutes,
        listener: None,
        picture: None,
        size: (0, 0),
        damage: None,
        waiting: false,
        drawn: None,
        visible: false,
        absolute,
        cursor: None,
        pointer: None,
        pointer_shown: true,
        fit_at: view.room.map(|_| Instant::now()),
    };
    change(out, ScreenChange::Moves(!absolute));
    session.see(view.visible).await?;
    Ok(session)
}

/// Takes in what happened to the window's screen, and says whether the machine still listens.
async fn seen(
    view: &mut View,
    session: Option<&mut Session>,
    event: ScreenEvent,
) -> zbus::Result<bool> {
    match event {
        ScreenEvent::Room {
            width,
            height,
            scale,
        } => {
            view.room = Some(Room {
                width,
                height,
                scale,
            });
        }
        ScreenEvent::Visible(visible) => view.visible = visible,
        _ => {}
    }
    if let Some(session) = session {
        session.event(event).await?;
    }
    Ok(true)
}

enum Picture {
    Shared,
    Copied { canvas: Canvas, format: u32 },
}

struct Session {
    out: Sender,
    display: Display,
    input: Input,
    bus: MessageStream,
    frames: mpsc::UnboundedSender<Frame>,
    incoming: mpsc::UnboundedReceiver<Frame>,
    absolutes: PropertyStream<'static, bool>,
    listener: Option<Connection>,
    picture: Option<Picture>,
    size: (u32, u32),
    damage: Option<Region>,
    waiting: bool,
    drawn: Option<oneshot::Sender<()>>,
    visible: bool,
    absolute: bool,
    cursor: Option<ScreenCursor>,
    pointer: Option<(i32, i32)>,
    pointer_shown: bool,
    fit_at: Option<Instant>,
}

impl Session {
    async fn wake(&mut self) -> Wake {
        loop {
            return tokio::select! {
                Some(frame) = self.incoming.recv() => Wake::Frame(frame),
                () = sleep_until(self.fit_at.unwrap_or_else(Instant::now)), if self.fit_at.is_some() => Wake::Fit,
                Some(_) = self.absolutes.next() => Wake::AbsoluteChanged,
                message = self.bus.next() => match message {
                    Some(Ok(_)) => continue,
                    _ => Wake::Ended,
                },
            };
        }
    }

    async fn woke(&mut self, wake: Wake, view: &View) -> zbus::Result<bool> {
        match wake {
            Wake::Frame(frame) => {
                self.frame(frame);
                self.present();
            }
            Wake::Fit => {
                self.fit_at = None;
                if let Some(room) = view.room {
                    self.fit(room).await;
                }
            }
            Wake::AbsoluteChanged => {
                self.absolute = self.display.mouse.is_absolute().await.unwrap_or(true);
                self.change(ScreenChange::Moves(!self.absolute));
                self.show_cursor();
            }
            Wake::Ended => return Ok(false),
        }
        Ok(true)
    }

    async fn event(&mut self, event: ScreenEvent) -> zbus::Result<()> {
        match event {
            ScreenEvent::Room { .. } => self.fit_at = Some(Instant::now() + SETTLES_IN),
            ScreenEvent::Visible(visible) => self.see(visible).await?,
            ScreenEvent::Presented => {
                self.waiting = false;
                self.let_draw();
                self.present();
            }
            ScreenEvent::Held(true) => {}
            ScreenEvent::Held(false) => self.input.release_all().await?,
            ScreenEvent::Key { code, pressed } => {
                if self.input.key(code, pressed).await? {
                    self.change(ScreenChange::LetGo);
                }
            }
            ScreenEvent::Moved(to) => self.input.moved_to(to).await?,
            ScreenEvent::MovedBy(by) => self.input.moved_by(by).await?,
            ScreenEvent::Button { code, pressed } => self.input.button(code, pressed).await?,
            ScreenEvent::Scrolled(by) => self.input.scroll(by).await?,
        }
        Ok(())
    }

    fn change(&self, to: ScreenChange) {
        change(&self.out, to);
    }

    /// Listens to the machine only while its screen can be seen, so a hidden window costs it
    /// nothing.
    async fn see(&mut self, visible: bool) -> zbus::Result<()> {
        self.visible = visible;
        if !visible {
            self.listener = None;
            self.damage = None;
            self.waiting = false;
            self.let_draw();
        } else if self.listener.is_none() {
            self.listener = Some(self.display.listen(self.frames.clone()).await?);
        }
        Ok(())
    }

    fn let_draw(&mut self) {
        if let Some(drawn) = self.drawn.take() {
            let _ = drawn.send(());
        }
    }

    /// Asks the machine's system for a screen that fills the room it has.
    async fn fit(
        &self,
        Room {
            width,
            height,
            scale,
        }: Room,
    ) {
        let even = |pixels: u32, least: u32| (pixels & !1).max(least);
        let (width, height) = (even(width, SMALLEST.0), even(height, SMALLEST.1));
        let millimetres = |pixels: u32| (pixels as f32 / scale / DPI * MILLIMETRES_PER_INCH) as u16;
        let asked = self
            .display
            .console
            .set_ui_info(millimetres(width), millimetres(height), 0, 0, width, height)
            .await;
        if let Err(error) = asked {
            eprintln!("Terrarium couldn't ask the machine to fit the window: {error}");
        }
    }

    fn frame(&mut self, frame: Frame) {
        match frame {
            Frame::Dmabuf(dmabuf) => self.show(shared(dmabuf), Picture::Shared),
            Frame::Mapped {
                fd,
                offset,
                width,
                height,
                stride,
                format,
            } => {
                if let Some(fourcc) = drm_format(format) {
                    let memory = ScreenMemory::Shared(ScreenPlane {
                        fd: fd.into(),
                        offset,
                        stride,
                    });
                    let picture = ScreenPicture {
                        width,
                        height,
                        fourcc,
                        bottom_up: false,
                        memory,
                    };
                    self.show(picture, Picture::Shared);
                }
            }
            Frame::Pixels {
                width,
                height,
                stride,
                format,
                data,
            } => {
                if let Err(error) = self.copy((width, height), stride, format, &data) {
                    eprintln!("Terrarium couldn't keep the machine's screen: {error}");
                }
            }
            Frame::PixelsChanged { rect, stride, data } => {
                if let Some(Picture::Copied { canvas, .. }) = &mut self.picture {
                    canvas.draw(rect, stride, &data);
                    self.changed(rect);
                }
            }
            Frame::Changed { rect, drawn } => {
                self.let_draw();
                self.drawn = drawn;
                self.changed(rect);
            }
            Frame::Disabled => {
                self.picture = None;
                self.change(ScreenChange::Shown(None));
            }
            Frame::Cursor {
                width,
                height,
                hot_x,
                hot_y,
                data,
            } => {
                let side = |length: i32| u32::try_from(length).ok().filter(|&length| length > 0);
                self.cursor = side(width).zip(side(height)).and_then(|(width, height)| {
                    let pixels = data.get(..width as usize * height as usize * 4)?;
                    Some(ScreenCursor {
                        width,
                        height,
                        hotspot: (hot_x, hot_y),
                        premultiplied_rgba: premultiplied_rgba(pixels),
                    })
                });
                if !self.absolute
                    && let Some(cursor) = &self.cursor
                {
                    let image = Image::from_premultiplied(
                        cursor.width,
                        cursor.height,
                        cursor.premultiplied_rgba.clone(),
                    );
                    self.out.frame(CURSOR, Some(image));
                }
                self.show_cursor();
            }
            Frame::Pointer { x, y, shown } => {
                self.pointer = Some((x, y));
                if !self.absolute || shown != self.pointer_shown {
                    self.pointer_shown = shown;
                    self.show_cursor();
                }
            }
        }
    }

    /// Makes the pointer over the screen the machine's own, or draws it into the screen when the
    /// machine moves it itself.
    fn show_cursor(&self) {
        let cursor = self.cursor.as_ref().filter(|_| self.pointer_shown);
        if self.absolute {
            self.out.send("terrarium.pointer", &None::<Pointer>);
            if cursor.is_some() || !self.pointer_shown {
                self.change(ScreenChange::Cursor(cursor.cloned()));
            }
            return;
        }
        let pointer = cursor.zip(self.pointer).map(|(cursor, (x, y))| Pointer {
            x: x - cursor.hotspot.0,
            y: y - cursor.hotspot.1,
            width: cursor.width,
            height: cursor.height,
        });
        self.out.send("terrarium.pointer", &pointer);
    }

    fn show(&mut self, picture: ScreenPicture, kept: Picture) {
        let (width, height) = (picture.width, picture.height);
        self.picture = Some(kept);
        self.damage = None;
        self.waiting = self.visible;
        self.change(ScreenChange::Shown(Some(ScreenBuffer::new(picture))));
        if self.size != (width, height) {
            self.size = (width, height);
            self.out
                .send("terrarium.screen", &Some(Size { width, height }));
        }
    }

    fn copy(
        &mut self,
        (width, height): (u32, u32),
        stride: u32,
        format: u32,
        data: &[u8],
    ) -> std::io::Result<()> {
        let Some(format) = drm_format(format) else {
            return Ok(());
        };
        let whole = Rect {
            x: 0,
            y: 0,
            width: width as i32,
            height: height as i32,
        };
        if let Some(Picture::Copied {
            canvas,
            format: shown,
        }) = &mut self.picture
            && canvas.fits(width, height)
            && *shown == format
        {
            canvas.draw(whole, stride, data);
            self.changed(whole);
            return Ok(());
        }
        let mut canvas = Canvas::new(width, height)?;
        canvas.draw(whole, stride, data);
        let picture = ScreenPicture {
            width,
            height,
            fourcc: format,
            bottom_up: false,
            memory: ScreenMemory::Shared(ScreenPlane {
                fd: canvas.memory()?,
                offset: 0,
                stride: canvas.stride(),
            }),
        };
        self.show(picture, Picture::Copied { canvas, format });
        Ok(())
    }

    fn changed(&mut self, rect: Rect) {
        let region = Region::new(rect.x, rect.y, rect.width, rect.height);
        self.damage = Some(match self.damage {
            Some(damage) => damage.union(region),
            None => region,
        });
    }

    /// Shows what changed once the last picture is on the screen. Without a window to show it in,
    /// the machine draws on straight away.
    fn present(&mut self) {
        if !self.visible || self.picture.is_none() {
            self.let_draw();
        } else if !self.waiting
            && let Some(damage) = self.damage.take()
        {
            self.waiting = true;
            self.change(ScreenChange::Drawn(damage));
        }
    }
}

fn shared(dmabuf: Dmabuf) -> ScreenPicture {
    let planes = dmabuf
        .planes
        .into_iter()
        .map(|Plane { fd, offset, stride }| ScreenPlane {
            fd: fd.into(),
            offset,
            stride,
        })
        .collect();
    ScreenPicture {
        width: dmabuf.width,
        height: dmabuf.height,
        fourcc: opaque(dmabuf.fourcc),
        bottom_up: dmabuf.y_inverted,
        memory: ScreenMemory::Dmabuf {
            modifier: dmabuf.modifier,
            planes,
        },
    }
}
