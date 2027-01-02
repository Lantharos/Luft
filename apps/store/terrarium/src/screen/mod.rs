//! The screen of the machine a window shows: what QEMU draws goes to the window as it is, one
//! picture for every one the window shows, and only while it can be seen.

mod picture;
mod session;

use crate::display::{Display, Frame, Input};
use adler::screen::{Region, ScreenChange, ScreenCursor, ScreenEvent, ScreenUpdate};
use adler::{App, Event, State, Topic, command};
use luft_machines::client;
use tokio::sync::{mpsc, oneshot};
use tokio::time::Instant;
use zbus::proxy::PropertyStream;
use zbus::{Connection, MessageStream};

use picture::Picture;

/// The number the window's one screen goes by.
const SOURCE: u32 = 0;

/// The size of the machine's screen in its own pixels, once it's here.
pub static SCREEN: Topic<Option<Size>> = Topic::new("screen").from_setup();
/// The pointer of a machine that moves it itself.
pub static POINTER: Topic<Option<Pointer>> = Topic::new("pointer").from_setup();
/// The machine's screen ended, which it also does when another window takes it.
pub static ENDED: Event<()> = Event::new("ended");

#[adler::data]
pub struct Size {
    width: u32,
    height: u32,
}

/// Where a machine that moves its own pointer draws it, in its pixels.
#[adler::data]
pub struct Pointer {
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
    pub fn start(app: &App) -> Self {
        app.send(&SCREEN, &None);
        app.send(&POINTER, &None);
        let (ask, asked) = mpsc::unbounded_channel();
        adler::spawn(run(app.clone(), asked));
        Self(ask)
    }
}

/// Shows a machine in the window's screen, or nothing.
#[command]
pub fn show_screen(stage: State<Stage>, machine: Option<String>) {
    let _ = stage.0.send(machine);
}

/// Gives the machine the keyboard and the pointer.
pub fn hold(app: &App) {
    change(app, ScreenChange::Hold);
}

fn change(app: &App, change: ScreenChange) {
    app.screen(ScreenUpdate {
        screen: SOURCE,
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

async fn run(app: App, mut asked: mpsc::UnboundedReceiver<Option<String>>) {
    let mut events = app.screen_events();
    let mut view = View::default();
    let mut shown: Option<Session> = None;
    loop {
        let happened = tokio::select! {
            ask = asked.recv() => match ask {
                Some(machine) => Happened::Asked(machine),
                None => return,
            },
            Some((_, event)) = events.recv() => Happened::Seen(event),
            wake = async { shown.as_mut().expect("a shown machine").wake().await }, if shown.is_some() => Happened::Woke(wake),
        };
        let result = match happened {
            Happened::Asked(machine) => {
                if shown.take().is_some() {
                    clear(&app);
                }
                match machine {
                    Some(machine) => open(&app, &machine, &view).await.map(|session| {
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
            clear(&app);
            app.emit(&ENDED, ());
        }
    }
}

fn clear(app: &App) {
    change(app, ScreenChange::LetGo);
    change(app, ScreenChange::Shown(None));
    change(app, ScreenChange::Moves(false));
    app.send(&SCREEN, &None);
    app.send(&POINTER, &None);
}

async fn open(app: &App, machine: &str, view: &View) -> Result<Session, zbus::Error> {
    let socket = client::open_display(machine)
        .await
        .map_err(|refused| zbus::Error::Failure(refused.to_string()))?;
    let display = Display::connect(socket).await?;
    let absolutes = display.mouse.receive_is_absolute_changed().await;
    let absolute = display.mouse.is_absolute().await.unwrap_or(true);
    let (frames, incoming) = mpsc::unbounded_channel();
    let mut session = Session {
        app: app.clone(),
        input: Input::new(&display),
        bus: MessageStream::from(display.console.inner().connection()),
        display,
        frames,
        incoming,
        absolutes,
        listener: None,
        picture: None,
        replaced: false,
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
    change(app, ScreenChange::Moves(!absolute));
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

struct Session {
    app: App,
    display: Display,
    input: Input,
    bus: MessageStream,
    frames: mpsc::UnboundedSender<Frame>,
    incoming: mpsc::UnboundedReceiver<Frame>,
    absolutes: PropertyStream<'static, bool>,
    listener: Option<Connection>,
    picture: Option<Picture>,
    /// Whether QEMU just handed over a new dmabuf. Letting go of the one before it then sounds like
    /// the screen going off.
    replaced: bool,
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
