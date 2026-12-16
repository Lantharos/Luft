use std::rc::Rc;

use kestrel_protocols::input_mode::client::{
    kestrel_input_mode_manager_v1::KestrelInputModeManagerV1,
    kestrel_input_mode_v1::{self, KestrelInputModeV1},
};
use wayland_client::globals::GlobalListContents;
use wayland_client::protocol::wl_registry::{self, WlRegistry};
use wayland_client::{Connection, Dispatch, QueueHandle};

use crate::desk::Desk;

const POSTURE_VERSION: u32 = 2;

#[derive(Clone, Copy, Default, PartialEq, Eq)]
pub struct Posture {
    pub tablet: bool,
    pub keyboard: bool,
}

#[derive(Default)]
pub struct State {
    mode: Option<KestrelInputModeV1>,
    tablet: Option<bool>,
    keyboard: Option<bool>,
}

impl State {
    fn posture(&self) -> Option<Posture> {
        Some(Posture {
            tablet: self.tablet?,
            keyboard: self.keyboard?,
        })
    }
}

pub fn follow(changed: impl Fn(Posture) + 'static) -> anyhow::Result<Rc<Desk<State>>> {
    Desk::connect(
        State::default(),
        |state, globals, handle| {
            let manager: KestrelInputModeManagerV1 =
                globals.bind(handle, POSTURE_VERSION..=POSTURE_VERSION, ())?;
            state.mode = Some(manager.get_input_mode(handle, ()));
            manager.destroy();
            Ok(())
        },
        move |desk: &Desk<State>| {
            if let Some(posture) = desk.state.borrow().posture() {
                changed(posture);
            }
        },
    )
}

impl Dispatch<KestrelInputModeV1, ()> for State {
    fn event(
        state: &mut Self,
        _: &KestrelInputModeV1,
        event: kestrel_input_mode_v1::Event,
        _: &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        match event {
            kestrel_input_mode_v1::Event::TabletMode { tablet } => state.tablet = Some(tablet != 0),
            kestrel_input_mode_v1::Event::Keyboard { attached } => {
                state.keyboard = Some(attached != 0)
            }
            _ => {}
        }
    }
}

impl Dispatch<KestrelInputModeManagerV1, ()> for State {
    fn event(
        _: &mut Self,
        _: &KestrelInputModeManagerV1,
        _: <KestrelInputModeManagerV1 as wayland_client::Proxy>::Event,
        _: &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
    }
}

impl Dispatch<WlRegistry, GlobalListContents> for State {
    fn event(
        _: &mut Self,
        _: &WlRegistry,
        _: wl_registry::Event,
        _: &GlobalListContents,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
    }
}
