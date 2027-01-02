mod card;
mod mixer;
mod model;

use std::cell::{Cell, RefCell};
use std::io::{ErrorKind, Read, Write};
use std::os::fd::AsRawFd;
use std::os::unix::net::UnixStream;
use std::rc::Rc;
use std::sync::mpsc::{self, Receiver};

use adler::{App, Builder, Event, State, Topic, Type, command, commands, events, topics};
use libpulse_binding::context::{self, Context};
use libpulse_binding::mainloop::api::Mainloop as _;
use libpulse_binding::mainloop::events::io::FlagSet;
use libpulse_binding::mainloop::standard::{IterateResult, Mainloop};
use libpulse_binding::proplist::{Proplist, properties};
use luft_i18n::t;
use serde::Serialize;
use settings_lib::SoundDirection;
use tokio::sync::oneshot;

use super::super::outside;
use mixer::{Done, Mixer, Target};
use model::Sound;

/// What plays and records sound, unless nothing does.
static SOUND: Topic<Option<Sound>> = Topic::new("sound");
/// How loud a device in use is right now.
static SOUND_LEVEL: Event<SoundLevel> = Event::new("sound-level");

#[derive(Serialize, Type)]
struct SoundLevel {
    direction: SoundDirection,
    peak: f32,
}

type Work = Box<dyn FnOnce(&Mixer) + Send>;

/// The thread that talks to the sound system, which ends once this is dropped.
struct Connection {
    work: mpsc::Sender<Work>,
    wake: UnixStream,
}

/// The connection, for as long as a page shows sound.
#[derive(Default)]
struct Following(RefCell<Option<Connection>>);

impl Connection {
    fn open(app: &App) -> std::io::Result<Self> {
        let (work, waiting) = mpsc::channel();
        let (wake, woken) = UnixStream::pair()?;
        wake.set_nonblocking(true)?;
        woken.set_nonblocking(true)?;
        let app = app.clone();
        std::thread::Builder::new()
            .name("sound".into())
            .spawn(move || {
                if run(&app, waiting, woken).is_none() {
                    app.send(&SOUND, &None);
                }
            })?;
        Ok(Self { work, wake })
    }

    fn start(&mut self, work: Work) {
        if self.work.send(work).is_err() {
            return;
        }
        if let Err(error) = self.wake.write(&[0])
            && error.kind() != ErrorKind::WouldBlock
        {
            eprintln!("The sound system can’t be asked: {error}");
        }
    }
}

impl Following {
    fn start(&self, work: impl FnOnce(&Mixer) + Send + 'static) {
        if let Some(connection) = &mut *self.0.borrow_mut() {
            connection.start(Box::new(work));
        }
    }

    /// Waits for the sound system to do something. What went away meanwhile needs no change.
    async fn change(&self, work: impl FnOnce(&Mixer, Done) + Send + 'static) -> Result<(), String> {
        let (answer, answered) = oneshot::channel();
        self.start(move |mixer| {
            let mut answer = Some(answer);
            work(
                mixer,
                Box::new(move |done| {
                    if let Some(answer) = answer.take() {
                        let _ = answer.send(done);
                    }
                }),
            );
        });
        if answered.await.unwrap_or(true) {
            Ok(())
        } else {
            Err(t!(settings_lib::L10N, "desktop-sound-refused"))
        }
    }
}

pub async fn follow(app: &App) {
    struct Ending(State<Following>);

    impl Drop for Ending {
        fn drop(&mut self) {
            self.0.0.take();
        }
    }

    let following = app.state::<Following>();
    match Connection::open(app) {
        Ok(connection) => {
            following.0.replace(Some(connection));
            let _ending = Ending(following);
            std::future::pending().await
        }
        Err(error) => {
            eprintln!("The sound system can’t be followed: {error}");
            app.send(&SOUND, &None);
        }
    }
}

/// Starts or stops measuring how loud the devices in use are.
#[command]
fn measure_sound(sound: State<Following>, on: bool) {
    sound.start(move |mixer| mixer.meter(on));
}

#[command]
async fn use_sound_device(
    sound: State<Following>,
    direction: SoundDirection,
    name: String,
) -> Result<(), String> {
    sound
        .change(move |mixer, done| mixer.use_device(direction, &name, done))
        .await
}

#[command]
async fn set_volume(
    sound: State<Following>,
    target: Target,
    index: u32,
    volume: f64,
) -> Result<(), String> {
    sound
        .change(move |mixer, done| mixer.set_volume(target, index, volume, done))
        .await
}

#[command]
async fn set_muted(
    sound: State<Following>,
    target: Target,
    index: u32,
    muted: bool,
) -> Result<(), String> {
    sound
        .change(move |mixer, done| mixer.set_muted(target, index, muted, done))
        .await
}

/// Has a device play or record through one of its ports.
#[command]
async fn use_sound_port(
    sound: State<Following>,
    direction: SoundDirection,
    index: u32,
    port: String,
) -> Result<(), String> {
    sound
        .change(move |mixer, done| mixer.use_port(direction, index, &port, done))
        .await
}

/// Makes the left side louder below 0, and the right side above it.
#[command]
async fn set_balance(sound: State<Following>, output: u32, balance: f32) -> Result<(), String> {
    sound
        .change(move |mixer, done| mixer.set_balance(output, balance, done))
        .await
}

#[command]
async fn use_card_profile(
    sound: State<Following>,
    card: u32,
    profile: String,
) -> Result<(), String> {
    sound
        .change(move |mixer, done| mixer.use_profile(card, &profile, done))
        .await
}

/// Has an app play somewhere else.
#[command]
async fn move_app_sound(sound: State<Following>, app: u32, output: u32) -> Result<(), String> {
    sound
        .change(move |mixer, done| mixer.move_app(app, output, done))
        .await
}

pub fn audio(app: Builder) -> Builder {
    app.commands(outside(commands![
        measure_sound,
        use_sound_device,
        set_volume,
        set_muted,
        use_sound_port,
        set_balance,
        use_card_profile,
        move_app_sound,
    ]))
    .topics(topics![SOUND])
    .events(events![SOUND_LEVEL])
    .setup(|app| {
        app.manage(Following::default());
        Ok(())
    })
}

fn run(app: &App, work: Receiver<Work>, mut woken: UnixStream) -> Option<()> {
    let mut mainloop = Mainloop::new()?;
    let mut props = Proplist::new()?;
    props
        .set_str(properties::APPLICATION_ID, "com.lantharos.settings")
        .ok()?;
    let mut client = Context::new_with_proplist(&mainloop, "com.lantharos.settings", &props)?;
    client
        .connect(None, context::FlagSet::NOAUTOSPAWN, None)
        .ok()?;
    let context = Rc::new(RefCell::new(client));
    let running = Rc::new(Cell::new(true));
    let mixer = Mixer::new(context.clone(), app.clone());
    context.borrow_mut().set_state_callback(Some(Box::new({
        let mixer = mixer.clone();
        let running = running.clone();
        let context = context.clone();
        move || {
            let state = context.borrow().get_state();
            match state {
                context::State::Ready => mixer.start(),
                context::State::Terminated | context::State::Failed => running.set(false),
                _ => (),
            }
        }
    })));
    let closed = Rc::new(Cell::new(false));
    let _listener = mainloop.new_io_event(
        woken.as_raw_fd(),
        FlagSet::INPUT | FlagSet::HANGUP | FlagSet::ERROR,
        Box::new({
            let closed = closed.clone();
            move |_, _, flags| {
                let mut bytes = [0; 128];
                if flags.intersects(FlagSet::ERROR | FlagSet::HANGUP)
                    || matches!(woken.read(&mut bytes), Ok(0))
                {
                    closed.set(true);
                }
                while let Ok(work) = work.try_recv() {
                    work(&mixer);
                }
            }
        }),
    )?;
    while running.get() && !closed.get() {
        if let IterateResult::Quit(_) | IterateResult::Err(_) = mainloop.iterate(true) {
            break;
        }
    }
    let mut client = context.borrow_mut();
    client.set_state_callback(None);
    client.set_subscribe_callback(None);
    client.disconnect();
    closed.get().then_some(())
}
