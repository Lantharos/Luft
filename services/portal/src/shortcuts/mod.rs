mod accelerators;
mod bindings;
mod choose;
mod dialogs;
mod store;

use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::rc::Rc;

use gio::glib::{self, Variant, variant::ObjectPath};
use gio::prelude::*;

use crate::portal::{
    CANCELLED, ENDED, Exported, PATH, Results, SUCCESS, register, respond, unknown,
};
use accelerators::{canonical, labels, reserved};
use bindings::{Bindings, Grab, Heard, Phase};
use choose::{Requested, choose, described, newly_bound};
use store::{AppShortcuts, Store};

const GLOBAL_SHORTCUTS: &str = "org.freedesktop.impl.portal.GlobalShortcuts";
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.GlobalShortcuts">
  <method name="CreateSession">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="BindShortcuts">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="a(sa{sv})" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="ListShortcuts">
    <arg type="o" direction="in"/><arg type="o" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="ConfigureShortcuts"><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/></method>
  <signal name="Activated"><arg type="o"/><arg type="s"/><arg type="t"/><arg type="a{sv}"/></signal>
  <signal name="Deactivated"><arg type="o"/><arg type="s"/><arg type="t"/><arg type="a{sv}"/></signal>
  <signal name="ShortcutsChanged"><arg type="o"/><arg type="a(sa{sv})"/></signal>
  <property name="version" type="u" access="read"/>
</interface></node>"#;

type Path = ObjectPath;

struct Held {
    grab: u64,
    id: String,
    canonical: String,
    pressed: Option<u32>,
    _grab: Grab,
}

struct Session {
    app_id: String,
    ids: Vec<String>,
    held: Vec<Held>,
    _exported: Exported,
}

pub struct GlobalShortcutsPortal {
    connection: gio::DBusConnection,
    store: Store,
    bindings: RefCell<Option<Bindings>>,
    sessions: RefCell<HashMap<String, Session>>,
}

impl GlobalShortcutsPortal {
    pub fn new(connection: gio::DBusConnection) -> anyhow::Result<Rc<Self>> {
        let portal = Rc::new(Self {
            connection,
            store: Store::new(),
            bindings: RefCell::new(None),
            sessions: RefCell::default(),
        });
        let heard = Rc::downgrade(&portal);
        let reconnected = heard.clone();
        let bindings = Bindings::connect(
            move |event| {
                if let Some(portal) = heard.upgrade() {
                    portal.trigger(event);
                }
            },
            move || {
                if let Some(portal) = reconnected.upgrade() {
                    portal.grab_again();
                }
            },
        )?;
        portal.bindings.replace(Some(bindings));
        Ok(portal)
    }

    pub fn register(self: &Rc<Self>) -> anyhow::Result<gio::RegistrationId> {
        let portal = self.clone();
        register(
            &self.connection,
            XML,
            GLOBAL_SHORTCUTS,
            move |method, parameters, invocation| portal.call(method, &parameters, invocation),
            &[("version", 2)],
        )
    }

    fn call(
        self: &Rc<Self>,
        method: &str,
        parameters: &Variant,
        invocation: gio::DBusMethodInvocation,
    ) {
        match method {
            "CreateSession" => match parameters.get::<(Path, Path, String, Results)>() {
                Some((_, session, app_id, _)) => {
                    self.create_session(session.as_str(), app_id, invocation)
                }
                None => unknown(invocation, method),
            },
            "BindShortcuts" => match parameters.get::<(Path, Path, Requested, String, Results)>() {
                Some((request, session, requested, ..)) => {
                    let portal = self.clone();
                    glib::spawn_future_local(async move {
                        let (code, results) = portal
                            .bind_shortcuts(request.as_str(), session.as_str(), requested)
                            .await;
                        respond(invocation, code, results);
                    });
                }
                None => unknown(invocation, method),
            },
            "ListShortcuts" => match parameters.get::<(Path, Path)>() {
                Some((_, session)) => {
                    let (code, results) = self.list_shortcuts(session.as_str());
                    respond(invocation, code, results);
                }
                None => unknown(invocation, method),
            },
            "ConfigureShortcuts" => match parameters.get::<(Path, String, Results)>() {
                Some((session, ..)) => {
                    invocation.return_value(None);
                    let portal = self.clone();
                    let session = session.as_str().to_owned();
                    glib::spawn_future_local(async move { portal.configure(&session).await });
                }
                None => unknown(invocation, method),
            },
            _ => unknown(invocation, method),
        }
    }

    fn create_session(
        self: &Rc<Self>,
        handle: &str,
        app_id: String,
        invocation: gio::DBusMethodInvocation,
    ) {
        let portal = Rc::downgrade(self);
        let path = handle.to_owned();
        let exported = Exported::session(&self.connection, handle, move || {
            if let Some(portal) = portal.upgrade() {
                portal.forget(&path);
            }
        });
        match exported {
            Ok(exported) => {
                self.sessions.borrow_mut().insert(
                    handle.to_owned(),
                    Session {
                        app_id,
                        ids: Vec::new(),
                        held: Vec::new(),
                        _exported: exported,
                    },
                );
                respond(invocation, SUCCESS, Results::new());
            }
            Err(error) => {
                eprintln!("luft-portal: couldn't start a shortcuts session for {app_id}: {error}");
                respond(invocation, ENDED, Results::new());
            }
        }
    }

    async fn bind_shortcuts(
        self: &Rc<Self>,
        request: &str,
        handle: &str,
        requested: Requested,
    ) -> (u32, Results) {
        let Some(app_id) = self.app_of(handle) else {
            return (ENDED, Results::new());
        };
        let stored = self.store.app(&app_id);
        let proposed = choose(&stored, &requested, self.unavailable(&app_id));
        let added: Vec<(String, String)> = newly_bound(&stored, &proposed, &requested)
            .into_iter()
            .map(|shortcut| (shortcut.description, labels(&shortcut.shortcuts)))
            .collect();
        if !added.is_empty() && !self.ask(request, &app_id, added).await {
            return (CANCELLED, Results::new());
        }
        if self.app_of(handle).is_none() {
            return (ENDED, Results::new());
        }
        let shortcuts = choose(
            &self.store.app(&app_id),
            &requested,
            self.unavailable(&app_id),
        );
        self.store.save(&app_id, shortcuts.clone());
        let ids: Vec<String> = requested.into_iter().map(|(id, _)| id).collect();
        let listed = described(&ids, &shortcuts);
        if let Some(session) = self.sessions.borrow_mut().get_mut(handle) {
            session.ids = ids;
        }
        self.grab(handle, &shortcuts);
        (
            SUCCESS,
            Results::from([("shortcuts".to_owned(), listed.to_variant())]),
        )
    }

    async fn ask(&self, request: &str, app_id: &str, added: Vec<(String, String)>) -> bool {
        let connection = self.connection.clone();
        let path = request.to_owned();
        let _request = Exported::request(&self.connection, request, move || {
            dialogs::cancel(&connection, &path)
        });
        dialogs::allow(&self.connection, request, app_id, added)
            .await
            .unwrap_or_else(|error| {
                eprintln!("luft-portal: couldn't ask about shortcuts for {app_id}: {error}");
                false
            })
    }

    fn list_shortcuts(&self, handle: &str) -> (u32, Results) {
        let sessions = self.sessions.borrow();
        let Some(session) = sessions.get(handle) else {
            return (ENDED, Results::new());
        };
        let listed = described(&session.ids, &self.store.app(&session.app_id));
        (
            SUCCESS,
            Results::from([("shortcuts".to_owned(), listed.to_variant())]),
        )
    }

    async fn configure(self: &Rc<Self>, handle: &str) {
        let Some(app_id) = self.app_of(handle) else {
            return;
        };
        let mut stored = self.store.app(&app_id);
        let rows = self
            .requested_by(&app_id)
            .into_iter()
            .filter_map(|id| {
                let shortcut = stored.remove(&id)?;
                Some((id, shortcut.description, shortcut.shortcuts))
            })
            .collect();
        let unavailable = self.unavailable(&app_id).into_iter().collect();
        let recorded = match dialogs::record(&self.connection, &app_id, rows, unavailable).await {
            Ok(Some(recorded)) => recorded,
            Ok(None) => return,
            Err(error) => {
                return eprintln!(
                    "luft-portal: couldn't change the shortcuts of {app_id}: {error}"
                );
            }
        };
        let mut shortcuts = self.store.app(&app_id);
        for (id, accelerators) in recorded {
            if let Some(shortcut) = shortcuts.get_mut(&id) {
                shortcut.shortcuts = accelerators;
                shortcut.chosen = true;
            }
        }
        self.store.save(&app_id, shortcuts.clone());
        let handles: Vec<(String, Vec<String>)> = self
            .sessions
            .borrow()
            .iter()
            .filter(|(_, session)| session.app_id == app_id)
            .map(|(handle, session)| (handle.clone(), session.ids.clone()))
            .collect();
        for (handle, ids) in handles {
            self.grab(&handle, &shortcuts);
            self.emit(
                "ShortcutsChanged",
                (as_path(&handle), described(&ids, &shortcuts)).to_variant(),
            );
        }
    }

    fn requested_by(&self, app_id: &str) -> Vec<String> {
        let mut requested: Vec<String> = Vec::new();
        let sessions = self.sessions.borrow();
        let ids = sessions
            .values()
            .filter(|session| session.app_id == app_id)
            .flat_map(|session| &session.ids);
        for id in ids {
            if !requested.contains(id) {
                requested.push(id.clone());
            }
        }
        requested
    }

    fn app_of(&self, handle: &str) -> Option<String> {
        Some(self.sessions.borrow().get(handle)?.app_id.clone())
    }

    fn unavailable(&self, app_id: &str) -> HashSet<String> {
        let mut unavailable = reserved();
        unavailable.extend(
            self.sessions
                .borrow()
                .values()
                .filter(|session| session.app_id != app_id)
                .flat_map(|session| session.held.iter().map(|held| held.canonical.clone())),
        );
        unavailable
    }

    fn grab(&self, handle: &str, shortcuts: &AppShortcuts) {
        let bindings = self.bindings.borrow();
        let bindings = bindings
            .as_ref()
            .expect("bindings connect before any session");
        let mut sessions = self.sessions.borrow_mut();
        let Some(session) = sessions.get_mut(handle) else {
            return;
        };
        let cut_short: Vec<(String, u32)> = session
            .held
            .iter()
            .filter_map(|held| Some((held.id.clone(), held.pressed?)))
            .collect();
        session.held = session
            .ids
            .iter()
            .flat_map(|id| {
                shortcuts
                    .get(id)
                    .into_iter()
                    .flat_map(|shortcut| shortcut.shortcuts.iter())
                    .map(move |accelerator| (id, accelerator))
            })
            .map(|(id, accelerator)| {
                let (grab, held) = bindings.grab(accelerator);
                Held {
                    grab,
                    id: id.clone(),
                    canonical: canonical(accelerator),
                    pressed: None,
                    _grab: held,
                }
            })
            .collect();
        drop(sessions);
        for (id, pressed) in cut_short {
            self.deactivate(handle, &id, pressed);
        }
    }

    fn deactivate(&self, handle: &str, id: &str, pressed: u32) {
        let parameters = (as_path(handle), id, u64::from(pressed), Results::new());
        self.emit("Deactivated", parameters.to_variant());
    }

    fn forget(&self, handle: &str) {
        self.sessions.borrow_mut().remove(handle);
    }

    fn grab_again(&self) {
        let sessions: Vec<(String, String)> = self
            .sessions
            .borrow()
            .iter()
            .map(|(handle, session)| (handle.clone(), session.app_id.clone()))
            .collect();
        for (handle, app_id) in sessions {
            self.grab(&handle, &self.store.app(&app_id));
        }
    }

    fn trigger(&self, heard: Heard) {
        let signal = match heard.phase {
            Phase::Pressed => "Activated",
            Phase::Released | Phase::Cancelled => "Deactivated",
        };
        let mut fired: Vec<(String, String, u32)> = Vec::new();
        for (handle, session) in self.sessions.borrow_mut().iter_mut() {
            for held in session
                .held
                .iter_mut()
                .filter(|held| held.grab == heard.grab)
            {
                let pressed = held.pressed.take();
                let time = match heard.phase {
                    Phase::Pressed => *held.pressed.insert(heard.time),
                    Phase::Released => heard.time,
                    Phase::Cancelled => pressed.unwrap_or_default(),
                };
                fired.push((handle.clone(), held.id.clone(), time));
            }
        }
        let options: Results = heard
            .token
            .map(|token| ("activation_token".to_owned(), token.to_variant()))
            .into_iter()
            .collect();
        for (handle, id, time) in fired {
            let time = u64::from(time);
            self.emit(signal, (as_path(&handle), id, time, &options).to_variant());
        }
    }

    fn emit(&self, signal: &str, parameters: Variant) {
        if let Err(error) =
            self.connection
                .emit_signal(None, PATH, GLOBAL_SHORTCUTS, signal, Some(&parameters))
        {
            eprintln!("luft-portal: couldn't send {signal}: {error}");
        }
    }
}

fn as_path(handle: &str) -> Path {
    Path::try_from(handle).expect("session handles are object paths")
}
