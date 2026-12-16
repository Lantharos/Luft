use std::rc::Rc;

use kestrel_protocols::shortcuts::client::{
    kestrel_shortcut_manager_v1::{self, Flags, KestrelShortcutManagerV1},
    kestrel_shortcut_v1::{self, KestrelShortcutV1},
};
use wayland_client::globals::GlobalListContents;
use wayland_client::protocol::wl_registry::WlRegistry;
use wayland_client::{Connection, Dispatch, QueueHandle};

use crate::desk::Desk;

pub enum Phase {
    Pressed,
    Released,
}

pub struct Heard {
    pub grab: u64,
    pub phase: Phase,
    pub time: u32,
}

#[derive(Default)]
pub struct State {
    manager: Option<KestrelShortcutManagerV1>,
    heard: Vec<Heard>,
}

pub struct Grab(KestrelShortcutV1);

impl Drop for Grab {
    fn drop(&mut self) {
        self.0.destroy();
    }
}

pub struct Bindings {
    desk: Rc<Desk<State>>,
    next: std::cell::Cell<u64>,
}

impl Bindings {
    pub fn connect(on_heard: impl Fn(Heard) + 'static) -> anyhow::Result<Self> {
        let desk = Desk::connect(
            State::default(),
            |state, globals, handle| {
                state.manager = Some(globals.bind(handle, 1..=2, ())?);
                Ok(())
            },
            move |desk: &Desk<State>| {
                let heard = std::mem::take(&mut desk.state.borrow_mut().heard);
                heard.into_iter().for_each(&on_heard);
            },
        )?;
        Ok(Self {
            desk,
            next: std::cell::Cell::new(1),
        })
    }

    pub fn grab(&self, accelerator: &str) -> (u64, Grab) {
        let id = self.next.get();
        self.next.set(id + 1);
        let state = self.desk.state.borrow();
        let manager = state
            .manager
            .as_ref()
            .expect("the manager is bound when connecting");
        let shortcut = manager.bind(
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
        _: &QueueHandle<Self>,
    ) {
        let (phase, time) = match event {
            kestrel_shortcut_v1::Event::Pressed { time, .. } => (Phase::Pressed, time),
            kestrel_shortcut_v1::Event::Released { time } => (Phase::Released, time),
            _ => return,
        };
        state.heard.push(Heard {
            grab: *grab,
            phase,
            time,
        });
    }
}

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
