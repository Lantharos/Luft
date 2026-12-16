use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::rc::{Rc, Weak};

use gio::glib::{self, VariantTy, variant::ObjectPath};
use gio::prelude::*;

use super::INHIBIT;
use super::hold::{SESSION_MANAGER, SESSION_MANAGER_PATH};
use crate::portal::{Exported, PATH, Results};

const CLIENT: &str = "org.gnome.SessionManager.ClientPrivate";
const SCREEN_SAVER: &str = "org.gnome.ScreenSaver";
const SCREEN_SAVER_PATH: &str = "/org/gnome/ScreenSaver";
const RUNNING: u32 = 1;
const QUERY_END: u32 = 2;
const ENDING: u32 = 3;

struct Monitor {
    awaiting: bool,
    _exported: Exported,
}

struct Client {
    path: String,
    _signals: [gio::SignalSubscription; 2],
}

pub struct Monitors {
    connection: gio::DBusConnection,
    monitors: RefCell<HashMap<String, Monitor>>,
    client: RefCell<Option<Client>>,
    registering: Cell<bool>,
    state: Cell<u32>,
    locked: Cell<bool>,
    _locking: gio::SignalSubscription,
}

impl Monitors {
    pub fn new(connection: gio::DBusConnection) -> Rc<Self> {
        let monitors = Rc::new_cyclic(|this: &Weak<Self>| {
            let heard = this.clone();
            let locking = connection.subscribe_to_signal(
                Some(SCREEN_SAVER),
                Some(SCREEN_SAVER),
                Some("ActiveChanged"),
                Some(SCREEN_SAVER_PATH),
                None,
                gio::DBusSignalFlags::NONE,
                move |signal| {
                    if let (Some(monitors), Some((active,))) =
                        (heard.upgrade(), signal.parameters.get::<(bool,)>())
                    {
                        monitors.set_locked(active);
                    }
                },
            );
            Self {
                connection,
                monitors: RefCell::default(),
                client: RefCell::new(None),
                registering: Cell::new(false),
                state: Cell::new(RUNNING),
                locked: Cell::new(false),
                _locking: locking,
            }
        });
        monitors.read_locked();
        monitors
    }

    pub fn create(self: &Rc<Self>, handle: &str) -> anyhow::Result<()> {
        let closed = Rc::downgrade(self);
        let path = handle.to_owned();
        let exported = Exported::session(&self.connection, handle, move || {
            if let Some(monitors) = closed.upgrade() {
                monitors.monitors.borrow_mut().remove(&path);
                monitors.answer_query();
            }
        })?;
        self.monitors.borrow_mut().insert(
            handle.to_owned(),
            Monitor {
                awaiting: false,
                _exported: exported,
            },
        );
        self.register();
        Ok(())
    }

    pub fn announce_to(&self, handle: &str) {
        let state = Results::from([
            (
                "screensaver-active".to_owned(),
                self.locked.get().to_variant(),
            ),
            ("session-state".to_owned(), self.state.get().to_variant()),
        ]);
        let path = ObjectPath::try_from(handle).expect("session handles are object paths");
        let sent = self.connection.emit_signal(
            None,
            PATH,
            INHIBIT,
            "StateChanged",
            Some(&(path, state).to_variant()),
        );
        if let Err(error) = sent {
            eprintln!("luft-portal: couldn't send StateChanged: {error}");
        }
    }

    pub fn responded(&self, handle: &str) {
        if let Some(monitor) = self.monitors.borrow_mut().get_mut(handle) {
            monitor.awaiting = false;
        }
        self.answer_query();
    }

    fn announce(&self) {
        let handles: Vec<String> = self.monitors.borrow().keys().cloned().collect();
        for handle in handles {
            self.announce_to(&handle);
        }
    }

    fn set_locked(&self, locked: bool) {
        if self.locked.replace(locked) != locked {
            self.announce();
        }
    }

    fn set_state(&self, state: u32) {
        self.state.set(state);
        self.announce();
    }

    fn read_locked(self: &Rc<Self>) {
        let monitors = Rc::downgrade(self);
        self.connection.call(
            Some(SCREEN_SAVER),
            SCREEN_SAVER_PATH,
            SCREEN_SAVER,
            "GetActive",
            None,
            VariantTy::new("(b)").ok(),
            gio::DBusCallFlags::NO_AUTO_START,
            -1,
            gio::Cancellable::NONE,
            move |reply| {
                if let (Some(monitors), Ok(reply)) = (monitors.upgrade(), reply) {
                    let (active,) = reply.get::<(bool,)>().expect("the reply type was checked");
                    monitors.set_locked(active);
                }
            },
        );
    }

    fn register(self: &Rc<Self>) {
        if self.client.borrow().is_some() || self.registering.replace(true) {
            return;
        }
        let monitors = self.clone();
        glib::spawn_future_local(async move {
            match monitors.register_client().await {
                Ok(client) => {
                    monitors.client.replace(Some(client));
                }
                Err(error) => eprintln!("luft-portal: couldn't follow the session ending: {error}"),
            }
            monitors.registering.set(false);
        });
    }

    async fn register_client(self: &Rc<Self>) -> anyhow::Result<Client> {
        let reply = self
            .connection
            .call_future(
                Some(SESSION_MANAGER),
                SESSION_MANAGER_PATH,
                SESSION_MANAGER,
                "RegisterClient",
                Some(&("org.freedesktop.portal", "").to_variant()),
                Some(VariantTy::new("(o)")?),
                gio::DBusCallFlags::NONE,
                -1,
            )
            .await?;
        let (path,) = reply
            .get::<(ObjectPath,)>()
            .expect("the reply type was checked");
        let ending = Rc::downgrade(self);
        let ending = self.connection.subscribe_to_signal(
            Some(SESSION_MANAGER),
            Some(CLIENT),
            None,
            Some(path.as_str()),
            None,
            gio::DBusSignalFlags::NONE,
            move |signal| {
                let Some(monitors) = ending.upgrade() else {
                    return;
                };
                match signal.signal_name {
                    "QueryEndSession" => monitors.query_end(),
                    "EndSession" => monitors.end(),
                    _ => {}
                }
            },
        );
        let running = Rc::downgrade(self);
        let running = self.connection.subscribe_to_signal(
            Some(SESSION_MANAGER),
            Some(SESSION_MANAGER),
            Some("SessionRunning"),
            Some(SESSION_MANAGER_PATH),
            None,
            gio::DBusSignalFlags::NONE,
            move |_| {
                if let Some(monitors) = running.upgrade() {
                    monitors.set_state(RUNNING);
                }
            },
        );
        Ok(Client {
            path: path.as_str().to_owned(),
            _signals: [ending, running],
        })
    }

    fn query_end(&self) {
        for monitor in self.monitors.borrow_mut().values_mut() {
            monitor.awaiting = true;
        }
        self.set_state(QUERY_END);
        self.answer_query();
    }

    fn end(&self) {
        self.set_state(ENDING);
        self.respond();
    }

    fn answer_query(&self) {
        let waiting = self
            .monitors
            .borrow()
            .values()
            .any(|monitor| monitor.awaiting);
        if self.state.get() == QUERY_END && !waiting {
            self.respond();
        }
    }

    fn respond(&self) {
        let Some(path) = self
            .client
            .borrow()
            .as_ref()
            .map(|client| client.path.clone())
        else {
            return;
        };
        self.connection.call(
            Some(SESSION_MANAGER),
            &path,
            CLIENT,
            "EndSessionResponse",
            Some(&(true, "").to_variant()),
            None,
            gio::DBusCallFlags::NONE,
            -1,
            gio::Cancellable::NONE,
            |reply| {
                if let Err(error) = reply {
                    eprintln!("luft-portal: couldn't let the session end: {error}");
                }
            },
        );
    }
}
