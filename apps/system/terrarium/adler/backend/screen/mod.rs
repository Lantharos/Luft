//! The screen of the machine a window shows: what QEMU draws goes to the window as it is, one
//! picture for every one the window shows, and only while it can be seen.

mod picture;
mod session;

use adler::shell::{Region, ScreenChange, ScreenCursor, ScreenEvent, ScreenUpdate};
use luft_machines::client;
use serde::Serialize;
use terrarium_lib::display::{Canvas, Display, Frame, Input};
use tokio::sync::{mpsc, oneshot};
use tokio::time::Instant;
use zbus::proxy::PropertyStream;
use zbus::{Connection, MessageStream};

use crate::Sender;

/// The number the window's one screen goes by.
const SCREEN: u32 = 0;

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
