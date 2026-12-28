use std::cell::{Cell, RefCell};
use std::io::{Read, Write};
use std::os::fd::AsRawFd;
use std::os::unix::net::UnixStream;
use std::rc::Rc;
use std::sync::mpsc::{self, Receiver};

use crate::Sender;
use libpulse_binding::context::{self, Context};
use libpulse_binding::mainloop::{
    api::Mainloop as _,
    events::io::FlagSet,
    standard::{IterateResult, Mainloop},
};
use libpulse_binding::proplist::{Proplist, properties};
use mixer::{Command, Mixer};

#[path = "../../desktop/src/panels/devices/sound/card.rs"]
mod card;
mod mixer;
#[path = "../../desktop/src/panels/devices/sound/model.rs"]
mod model;

pub struct Sound {
    commands: mpsc::Sender<Command>,
    wake: UnixStream,
}

impl Sound {
    pub fn start(out: Sender) -> Option<Self> {
        let (commands, queue) = mpsc::channel();
        let (wake, woken) = UnixStream::pair().ok()?;
        wake.set_nonblocking(true).ok()?;
        woken.set_nonblocking(true).ok()?;
        std::thread::Builder::new()
            .name("sound".into())
            .spawn(move || {
                if run(&out, queue, woken).is_none() {
                    out.send("settings.audio", &serde_json::Value::Null);
                }
            })
            .ok()?;
        Some(Self { commands, wake })
    }

    pub fn send(&mut self, json: &str) -> Option<()> {
        if super::system::preview() {
            return None;
        }
        self.commands.send(serde_json::from_str(json).ok()?).ok()?;
        match self.wake.write(&[0]) {
            Ok(_) => Some(()),
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => Some(()),
            Err(_) => None,
        }
    }
}

fn run(out: &Sender, commands: Receiver<Command>, mut woken: UnixStream) -> Option<()> {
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
    let mixer = Mixer::new(context.clone(), out.clone());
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
                while let Ok(command) = commands.try_recv() {
                    mixer.handle(command);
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
