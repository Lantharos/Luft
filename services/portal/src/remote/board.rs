use std::cell::RefCell;
use std::os::fd::{AsFd, AsRawFd, OwnedFd};
use std::rc::Rc;
use std::sync::Mutex;

use gio::glib;
use wayland_client::globals::{GlobalListContents, registry_queue_init};
use wayland_client::protocol::{wl_registry::WlRegistry, wl_seat::WlSeat};
use wayland_client::{
    Connection, Dispatch, EventQueue, Proxy, QueueHandle, delegate_noop, event_created_child,
};
use wayland_protocols::ext::data_control::v1::client::{
    ext_data_control_device_v1::{self, ExtDataControlDeviceV1},
    ext_data_control_manager_v1::ExtDataControlManagerV1,
    ext_data_control_offer_v1::{self, ExtDataControlOfferV1},
    ext_data_control_source_v1::{self, ExtDataControlSourceV1},
};

pub enum Change {
    Owner { mime_types: Vec<String>, ours: bool },
    Transfer { mime_type: String, fd: OwnedFd },
}

#[derive(Default)]
struct State {
    offer: Option<ExtDataControlOfferV1>,
    source: Option<ExtDataControlSourceV1>,
    changes: Vec<Change>,
}

struct Shared {
    connection: Connection,
    queue: RefCell<EventQueue<State>>,
    state: RefCell<State>,
    manager: ExtDataControlManagerV1,
    device: ExtDataControlDeviceV1,
}

pub struct Board {
    shared: Rc<Shared>,
    watch: Option<glib::SourceId>,
}

impl Board {
    pub fn connect(on_change: impl Fn(Change) + 'static) -> anyhow::Result<Self> {
        let connection = Connection::connect_to_env()?;
        let (globals, mut queue) = registry_queue_init::<State>(&connection)?;
        let handle = queue.handle();
        let seat: WlSeat = globals.bind(&handle, 1..=9, ())?;
        let manager: ExtDataControlManagerV1 = globals.bind(&handle, 1..=1, ())?;
        let device = manager.get_data_device(&seat, &handle, ());
        let mut state = State::default();
        queue.roundtrip(&mut state)?;
        let shared = Rc::new(Shared {
            connection,
            queue: RefCell::new(queue),
            state: RefCell::new(state),
            manager,
            device,
        });
        shared.deliver(&on_change);
        let readable = shared.connection.backend().poll_fd().as_raw_fd();
        let watched = Rc::downgrade(&shared);
        let watch =
            glib_unix::unix_fd_add_local(
                readable,
                glib::IOCondition::IN,
                move |_, _| match watched.upgrade() {
                    Some(shared) if shared.read() => {
                        shared.deliver(&on_change);
                        glib::ControlFlow::Continue
                    }
                    _ => glib::ControlFlow::Break,
                },
            );
        Ok(Self {
            shared,
            watch: Some(watch),
        })
    }

    pub fn set_selection(&self, mime_types: &[String]) {
        let shared = &self.shared;
        let handle = shared.queue.borrow().handle();
        let source = shared.manager.create_data_source(&handle, ());
        for mime_type in mime_types {
            source.offer(mime_type.clone());
        }
        shared.device.set_selection(Some(&source));
        shared.state.borrow_mut().source = Some(source);
        let _ = shared.connection.flush();
    }

    pub fn read(&self, mime_type: &str) -> anyhow::Result<OwnedFd> {
        let state = self.shared.state.borrow();
        let offer = state
            .offer
            .as_ref()
            .ok_or_else(|| anyhow::anyhow!("nothing is copied"))?;
        let (reading, writing) = rustix::pipe::pipe_with(rustix::pipe::PipeFlags::CLOEXEC)?;
        offer.receive(mime_type.to_owned(), writing.as_fd());
        self.shared.connection.flush()?;
        Ok(reading)
    }
}

impl Drop for Board {
    fn drop(&mut self) {
        if let Some(watch) = self.watch.take() {
            watch.remove();
        }
        self.shared.device.destroy();
        let _ = self.shared.connection.flush();
    }
}

impl Shared {
    fn read(&self) -> bool {
        let mut queue = self.queue.borrow_mut();
        if let Some(guard) = queue.prepare_read()
            && guard.read().is_err()
        {
            return false;
        }
        queue.dispatch_pending(&mut self.state.borrow_mut()).is_ok()
    }

    fn deliver(&self, on_change: &impl Fn(Change)) {
        let changes = std::mem::take(&mut self.state.borrow_mut().changes);
        changes.into_iter().for_each(on_change);
        let _ = self.connection.flush();
    }
}

fn offered(offer: &ExtDataControlOfferV1) -> Vec<String> {
    offer
        .data::<Mutex<Vec<String>>>()
        .map(|mime_types| {
            mime_types
                .lock()
                .expect("offer locks are never poisoned")
                .clone()
        })
        .unwrap_or_default()
}

impl Dispatch<ExtDataControlDeviceV1, ()> for State {
    fn event(
        state: &mut Self,
        _: &ExtDataControlDeviceV1,
        event: ext_data_control_device_v1::Event,
        _: &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        match event {
            ext_data_control_device_v1::Event::Selection { id } => {
                if let Some(previous) = std::mem::replace(&mut state.offer, id) {
                    previous.destroy();
                }
                state.changes.push(Change::Owner {
                    mime_types: state.offer.as_ref().map(offered).unwrap_or_default(),
                    ours: state.source.is_some(),
                });
            }
            ext_data_control_device_v1::Event::PrimarySelection { id: Some(offer) } => {
                offer.destroy();
            }
            _ => {}
        }
    }

    event_created_child!(State, ExtDataControlDeviceV1, [
        ext_data_control_device_v1::EVT_DATA_OFFER_OPCODE => (ExtDataControlOfferV1, Mutex::new(Vec::new())),
    ]);
}

impl Dispatch<ExtDataControlOfferV1, Mutex<Vec<String>>> for State {
    fn event(
        _: &mut Self,
        _: &ExtDataControlOfferV1,
        event: ext_data_control_offer_v1::Event,
        mime_types: &Mutex<Vec<String>>,
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        if let ext_data_control_offer_v1::Event::Offer { mime_type } = event {
            mime_types
                .lock()
                .expect("offer locks are never poisoned")
                .push(mime_type);
        }
    }
}

impl Dispatch<ExtDataControlSourceV1, ()> for State {
    fn event(
        state: &mut Self,
        source: &ExtDataControlSourceV1,
        event: ext_data_control_source_v1::Event,
        _: &(),
        _: &Connection,
        _: &QueueHandle<Self>,
    ) {
        match event {
            ext_data_control_source_v1::Event::Send { mime_type, fd } => {
                state.changes.push(Change::Transfer { mime_type, fd });
            }
            ext_data_control_source_v1::Event::Cancelled => {
                if state.source.as_ref() == Some(source) {
                    state.source = None;
                }
                source.destroy();
            }
            _ => {}
        }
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

delegate_noop!(State: ignore WlSeat);
delegate_noop!(State: ExtDataControlManagerV1);
