use std::cell::RefCell;
use std::os::fd::AsRawFd;
use std::rc::Rc;

use gio::glib;
use wayland_client::globals::{GlobalList, GlobalListContents, registry_queue_init};
use wayland_client::protocol::wl_registry::WlRegistry;
use wayland_client::{Connection, Dispatch, EventQueue, QueueHandle};

pub struct Desk<S: 'static> {
    connection: Connection,
    queue: RefCell<EventQueue<S>>,
    pub state: RefCell<S>,
}

impl<S: Dispatch<WlRegistry, GlobalListContents> + 'static> Desk<S> {
    pub fn connect(
        state: S,
        bind: impl FnOnce(&mut S, &GlobalList, &QueueHandle<S>) -> anyhow::Result<()>,
        heard: impl Fn(&Self) + 'static,
    ) -> anyhow::Result<Rc<Self>> {
        let connection = Connection::connect_to_env()?;
        let (globals, mut queue) = registry_queue_init::<S>(&connection)?;
        let mut state = state;
        bind(&mut state, &globals, &queue.handle())?;
        queue.roundtrip(&mut state)?;
        let desk = Rc::new(Self {
            connection,
            queue: RefCell::new(queue),
            state: RefCell::new(state),
        });
        heard(&desk);
        let readable = desk.connection.backend().poll_fd().as_raw_fd();
        let watched = Rc::downgrade(&desk);
        glib_unix::unix_fd_add_local(readable, glib::IOCondition::IN, move |_, _| {
            match watched.upgrade() {
                Some(desk) if desk.read() => {
                    heard(&desk);
                    glib::ControlFlow::Continue
                }
                _ => glib::ControlFlow::Break,
            }
        });
        Ok(desk)
    }

    pub fn handle(&self) -> QueueHandle<S> {
        self.queue.borrow().handle()
    }

    pub fn flush(&self) {
        let _ = self.connection.flush();
    }

    fn read(&self) -> bool {
        let mut queue = self.queue.borrow_mut();
        if let Some(guard) = queue.prepare_read()
            && guard.read().is_err()
        {
            return false;
        }
        queue.dispatch_pending(&mut self.state.borrow_mut()).is_ok()
    }
}
