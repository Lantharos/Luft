mod hold;
mod monitor;

use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use gio::glib::{self, Variant, variant::ObjectPath};
use gio::prelude::*;

use crate::portal::{ENDED, Exported, Results, SUCCESS, option, register, unknown};
use hold::Hold;
use monitor::Monitors;

const INHIBIT: &str = "org.freedesktop.impl.portal.Inhibit";
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.Inhibit">
  <method name="Inhibit">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="u" direction="in"/><arg type="a{sv}" direction="in"/>
  </method>
  <method name="CreateMonitor">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
    <arg type="u" direction="out"/>
  </method>
  <method name="QueryEndResponse"><arg type="o" direction="in"/></method>
  <signal name="StateChanged"><arg type="o"/><arg type="a{sv}"/></signal>
</interface></node>"#;

struct Inhibition {
    hold: Option<Hold>,
    _request: Exported,
    _caller: gio::SignalSubscription,
}

pub struct InhibitPortal {
    connection: gio::DBusConnection,
    inhibitions: RefCell<HashMap<String, Inhibition>>,
    monitors: Rc<Monitors>,
}

impl InhibitPortal {
    pub fn new(connection: gio::DBusConnection) -> Rc<Self> {
        Rc::new(Self {
            monitors: Monitors::new(connection.clone()),
            connection,
            inhibitions: RefCell::default(),
        })
    }

    pub fn register(self: &Rc<Self>) -> anyhow::Result<gio::RegistrationId> {
        let portal = self.clone();
        register(
            &self.connection,
            XML,
            INHIBIT,
            move |method, parameters, invocation| portal.call(method, &parameters, invocation),
            &[],
        )
    }

    fn call(
        self: &Rc<Self>,
        method: &str,
        parameters: &Variant,
        invocation: gio::DBusMethodInvocation,
    ) {
        match method {
            "Inhibit" => match parameters.get::<(ObjectPath, String, String, u32, Results)>() {
                Some((handle, app_id, _, flags, options)) => {
                    let caller = invocation
                        .sender()
                        .expect("bus messages have a sender")
                        .to_string();
                    invocation.return_value(None);
                    let reason = option::<String>(&options, "reason").unwrap_or_default();
                    self.inhibit(handle.as_str(), &caller, app_id, reason, flags);
                }
                None => unknown(invocation, method),
            },
            "CreateMonitor" => match parameters.get::<(ObjectPath, ObjectPath, String, String)>() {
                Some((_, session, app_id, _)) => match self.monitors.create(session.as_str()) {
                    Ok(()) => {
                        invocation.return_value(Some(&(SUCCESS,).to_variant()));
                        self.monitors.announce_to(session.as_str());
                    }
                    Err(error) => {
                        eprintln!("luft-portal: couldn't follow the session for {app_id}: {error}");
                        invocation.return_value(Some(&(ENDED,).to_variant()));
                    }
                },
                None => unknown(invocation, method),
            },
            "QueryEndResponse" => match parameters.get::<(ObjectPath,)>() {
                Some((session,)) => {
                    invocation.return_value(None);
                    self.monitors.responded(session.as_str());
                }
                None => unknown(invocation, method),
            },
            _ => unknown(invocation, method),
        }
    }

    fn inhibit(
        self: &Rc<Self>,
        handle: &str,
        caller: &str,
        app_id: String,
        reason: String,
        flags: u32,
    ) {
        let closed = Rc::downgrade(self);
        let path = handle.to_owned();
        let request = Exported::request(&self.connection, handle, move || {
            if let Some(portal) = closed.upgrade() {
                portal.inhibitions.borrow_mut().remove(&path);
            }
        });
        let request = match request {
            Ok(request) => request,
            Err(error) => {
                return eprintln!(
                    "luft-portal: couldn't inhibit the session for {app_id}: {error}"
                );
            }
        };
        let vanished = Rc::downgrade(self);
        let path = handle.to_owned();
        let caller = self.connection.subscribe_to_signal(
            Some("org.freedesktop.DBus"),
            Some("org.freedesktop.DBus"),
            Some("NameOwnerChanged"),
            Some("/org/freedesktop/DBus"),
            Some(caller),
            gio::DBusSignalFlags::NONE,
            move |_| {
                if let Some(portal) = vanished.upgrade() {
                    portal.inhibitions.borrow_mut().remove(&path);
                }
            },
        );
        self.inhibitions.borrow_mut().insert(
            handle.to_owned(),
            Inhibition {
                hold: None,
                _request: request,
                _caller: caller,
            },
        );
        let portal = self.clone();
        let handle = handle.to_owned();
        glib::spawn_future_local(async move {
            let hold = Hold::take(&portal.connection, &app_id, &reason, flags).await;
            if let Some(inhibition) = portal.inhibitions.borrow_mut().get_mut(&handle) {
                inhibition.hold = Some(hold);
            }
        });
    }
}
