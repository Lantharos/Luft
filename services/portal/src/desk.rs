use std::cell::RefCell;
use std::os::fd::AsRawFd;
use std::rc::{Rc, Weak};

use anyhow::Context;
use gio::glib;
use wayland_client::globals::{GlobalList, GlobalListContents, registry_queue_init};
use wayland_client::protocol::wl_registry::WlRegistry;
use wayland_client::{Connection, Dispatch, EventQueue, QueueHandle};

type Bind<S> = fn(&mut S, &GlobalList, &QueueHandle<S>) -> anyhow::Result<()>;

struct Link<S: 'static> {
    connection: Connection,
    queue: EventQueue<S>,
    state: S,
}

/// A connection to Kestrel that is made again when Kestrel starts again after
/// a crash. The session keeps its socket, so connecting works at once and the
/// first answer waits for Kestrel.
pub struct Desk<S: 'static> {
    connection: RefCell<Connection>,
    queue: RefCell<EventQueue<S>>,
    pub state: RefCell<S>,
    bind: Bind<S>,
    heard: Box<dyn Fn(&Self)>,
    reconnected: Box<dyn Fn()>,
}

impl<S> Link<S>
where
    S: Dispatch<WlRegistry, GlobalListContents> + Default + Send + 'static,
{
    fn open(connection: Connection, bind: Bind<S>) -> anyhow::Result<Self> {
        let (globals, mut queue) = registry_queue_init::<S>(&connection)?;
        let mut state = S::default();
        bind(&mut state, &globals, &queue.handle())?;
        queue.roundtrip(&mut state)?;
        Ok(Self {
            connection,
            queue,
            state,
        })
    }

    async fn reopen(bind: Bind<S>) -> anyhow::Result<Self> {
        loop {
            let connection = Connection::connect_to_env()?;
            let kept = connection.clone();
            let opened = gio::spawn_blocking(move || Self::open(connection, bind))
                .await
                .ok()
                .context("the connection was given up")?;
            if opened.is_ok() || kept.flush().is_ok() {
                return opened;
            }
        }
    }
}

impl<S> Desk<S>
where
    S: Dispatch<WlRegistry, GlobalListContents> + Default + Send + 'static,
{
    pub fn connect(
        bind: Bind<S>,
        heard: impl Fn(&Self) + 'static,
        reconnected: impl Fn() + 'static,
    ) -> anyhow::Result<Rc<Self>> {
        let link = Link::open(Connection::connect_to_env()?, bind)?;
        let desk = Rc::new(Self {
            connection: RefCell::new(link.connection),
            queue: RefCell::new(link.queue),
            state: RefCell::new(link.state),
            bind,
            heard: Box::new(heard),
            reconnected: Box::new(reconnected),
        });
        desk.follow();
        Ok(desk)
    }

    pub fn handle(&self) -> QueueHandle<S> {
        self.queue.borrow().handle()
    }

    pub fn flush(&self) {
        let _ = self.connection.borrow().flush();
    }

    fn follow(self: &Rc<Self>) {
        (self.heard)(self);
        let readable = self.connection.borrow().backend().poll_fd().as_raw_fd();
        let desk = Rc::downgrade(self);
        glib_unix::unix_fd_add_local(readable, glib::IOCondition::IN, move |_, _| {
            let Some(connected) = desk.upgrade() else {
                return glib::ControlFlow::Break;
            };
            if connected.read() {
                (connected.heard)(&connected);
                return glib::ControlFlow::Continue;
            }
            glib::spawn_future_local(Self::reconnect(desk.clone(), connected.bind));
            glib::ControlFlow::Break
        });
    }

    async fn reconnect(desk: Weak<Self>, bind: Bind<S>) {
        let link = Link::reopen(bind).await;
        let Some(desk) = desk.upgrade() else {
            return;
        };
        match link {
            Ok(link) => {
                desk.connection.replace(link.connection);
                desk.queue.replace(link.queue);
                desk.state.replace(link.state);
                (desk.reconnected)();
                desk.follow();
            }
            Err(error) => eprintln!("luft-portal: couldn't connect to Kestrel again: {error}"),
        }
    }

    fn read(&self) -> bool {
        let mut queue = self.queue.borrow_mut();
        if let Some(guard) = queue.prepare_read()
            && guard.read().is_err()
        {
            return false;
        }
        let dispatched = queue.dispatch_pending(&mut self.state.borrow_mut());
        self.flush();
        dispatched.is_ok()
    }
}
