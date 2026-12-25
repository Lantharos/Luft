use std::cell::Cell;
use std::collections::VecDeque;
use std::rc::Rc;

use kestrel_protocols::shortcuts::client::{
    kestrel_shortcut_manager_v1::{self, Flags, KestrelShortcutManagerV1},
    kestrel_shortcut_v1::{self, KestrelShortcutV1},
};
use wayland_client::globals::GlobalListContents;
use wayland_client::protocol::wl_registry::WlRegistry;
use wayland_client::protocol::wl_seat::WlSeat;
use wayland_client::{Connection, Dispatch, QueueHandle, delegate_noop};
use wayland_protocols::xdg::activation::v1::client::{
    xdg_activation_token_v1::{self, XdgActivationTokenV1},
    xdg_activation_v1::XdgActivationV1,
};

use crate::desk::Desk;

pub enum Phase {
    Pressed,
    Released,
    /// A held shortcut cut short, as by locking. It carries no time.
    Cancelled,
}

pub struct Heard {
    pub grab: u64,
    pub phase: Phase,
    pub time: u32,
    pub token: Option<String>,
    awaited: Option<XdgActivationTokenV1>,
}

struct Globals {
    manager: KestrelShortcutManagerV1,
    activation: XdgActivationV1,
    seat: WlSeat,
}

#[derive(Default)]
pub struct State {
    globals: Option<Globals>,
    heard: VecDeque<Heard>,
}

impl State {
    fn globals(&self) -> &Globals {
        self.globals
            .as_ref()
            .expect("the globals are bound when connecting")
    }

    fn token(&self, serial: u32, handle: &QueueHandle<Self>) -> XdgActivationTokenV1 {
        let globals = self.globals();
        let token = globals.activation.get_activation_token(handle, ());
        token.set_serial(serial, &globals.seat);
        token.commit();
        token
    }

    fn ready(&mut self) -> Vec<Heard> {
        let count = self
            .heard
            .iter()
            .take_while(|heard| heard.awaited.is_none())
            .count();
        self.heard.drain(..count).collect()
    }
}

pub struct Grab(KestrelShortcutV1);

impl Drop for Grab {
    fn drop(&mut self) {
        self.0.destroy();
    }
}

pub struct Bindings {
    desk: Rc<Desk<State>>,
    next: Cell<u64>,
}

impl Bindings {
    pub fn connect(
        on_heard: impl Fn(Heard) + 'static,
        reconnected: impl Fn() + 'static,
    ) -> anyhow::Result<Self> {
        let desk = Desk::connect(
            |state: &mut State, globals, handle| {
                state.globals = Some(Globals {
                    manager: globals.bind(handle, 1..=2, ())?,
                    activation: globals.bind(handle, 1..=1, ())?,
                    seat: globals.bind(handle, 1..=1, ())?,
                });
                Ok(())
            },
            move |desk: &Desk<State>| {
                let heard = desk.state.borrow_mut().ready();
                heard.into_iter().for_each(&on_heard);
            },
            reconnected,
        )?;
        Ok(Self {
            desk,
            next: Cell::new(1),
        })
    }

    pub fn grab(&self, accelerator: &str) -> (u64, Grab) {
        let id = self.next.get();
        self.next.set(id + 1);
        let state = self.desk.state.borrow();
        let shortcut = state.globals().manager.bind(
            accelerator.to_owned(),
            Flags::Unmaskable,
            &self.desk.handle(),
            id,
        );
        self.desk.flush();
        (id, Grab(shortcut))
    }
}

impl Dispatch<KestrelShortcutManagerV1, ()> for State {
    fn event(
        _: &mut Self,
        _: &KestrelShortcutManagerV1,
        _: kestrel_shortcut_manager_v1::Event,
        _: &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
    }
}

impl Dispatch<KestrelShortcutV1, u64> for State {
    fn event(
        state: &mut Self,
        _: &KestrelShortcutV1,
        event: kestrel_shortcut_v1::Event,
        grab: &u64,
        _: &Connection,
        handle: &QueueHandle<Self>,
    ) {
        let (phase, time, awaited) = match event {
            kestrel_shortcut_v1::Event::Pressed { serial, time } => {
                (Phase::Pressed, time, Some(state.token(serial, handle)))
            }
            kestrel_shortcut_v1::Event::Released { time } => (Phase::Released, time, None),
            kestrel_shortcut_v1::Event::Cancelled => (Phase::Cancelled, 0, None),
            _ => return,
        };
        state.heard.push_back(Heard {
            grab: *grab,
            phase,
            time,
            token: None,
            awaited,
        });
    }
}

impl Dispatch<XdgActivationTokenV1, ()> for State {
    fn event(
        state: &mut Self,
        proxy: &XdgActivationTokenV1,
        event: xdg_activation_token_v1::Event,
        _: &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let xdg_activation_token_v1::Event::Done { token } = event
            && let Some(heard) = state
                .heard
                .iter_mut()
                .find(|heard| heard.awaited.as_ref() == Some(proxy))
        {
            heard.token = Some(token);
            heard.awaited = None;
            proxy.destroy();
        }
    }
}

delegate_noop!(State: XdgActivationV1);
delegate_noop!(State: ignore WlSeat);

impl Dispatch<WlRegistry, GlobalListContents> for State {
    fn event(
        _: &mut Self,
        _: &WlRegistry,
        _: wayland_client::protocol::wl_registry::Event,
        _: &GlobalListContents,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
    }
}
