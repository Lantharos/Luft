mod board;
mod clipboard;
mod input;
mod keys;

use std::rc::Rc;

use gio::glib::{self, Variant};
use gio::prelude::*;

pub use clipboard::{Clipboard, ClipboardPortal};
pub use input::Input;

use crate::capture::RemoteInput;
use crate::capture::grants::{Grants, Kind};
use crate::capture::session::{self, Remembered, Remote, Session, Sessions};
use crate::portal::{CANCELLED, ENDED, Results, SUCCESS, option, register, respond, unknown};

const REMOTE_DESKTOP: &str = "org.freedesktop.impl.portal.RemoteDesktop";
const VERSION: u32 = 2;
const KEYBOARD: u32 = 1;
const POINTER: u32 = 2;
const TOUCHSCREEN: u32 = 4;
const ALL_DEVICES: u32 = KEYBOARD | POINTER | TOUCHSCREEN;
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.RemoteDesktop">
  <method name="CreateSession">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="SelectDevices">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="Start">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="NotifyPointerMotion">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="d" direction="in"/><arg type="d" direction="in"/>
  </method>
  <method name="NotifyPointerMotionAbsolute">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="u" direction="in"/><arg type="d" direction="in"/><arg type="d" direction="in"/>
  </method>
  <method name="NotifyPointerButton">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="i" direction="in"/><arg type="u" direction="in"/>
  </method>
  <method name="NotifyPointerAxis">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="d" direction="in"/><arg type="d" direction="in"/>
  </method>
  <method name="NotifyPointerAxisDiscrete">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="u" direction="in"/><arg type="i" direction="in"/>
  </method>
  <method name="NotifyKeyboardKeycode">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="i" direction="in"/><arg type="u" direction="in"/>
  </method>
  <method name="NotifyKeyboardKeysym">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="i" direction="in"/><arg type="u" direction="in"/>
  </method>
  <method name="NotifyTouchDown">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="u" direction="in"/><arg type="u" direction="in"/><arg type="d" direction="in"/><arg type="d" direction="in"/>
  </method>
  <method name="NotifyTouchMotion">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="u" direction="in"/><arg type="u" direction="in"/><arg type="d" direction="in"/><arg type="d" direction="in"/>
  </method>
  <method name="NotifyTouchUp">
    <arg type="o" direction="in"/><arg type="a{sv}" direction="in"/><arg type="u" direction="in"/>
  </method>
  <method name="ConnectToEIS">
    <arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="h" direction="out"/>
  </method>
  <property name="AvailableDeviceTypes" type="u" access="read"/>
  <property name="version" type="u" access="read"/>
</interface></node>"#;

type Handle = glib::variant::ObjectPath;

pub struct RemoteDesktopPortal {
    connection: gio::DBusConnection,
    grants: Rc<Grants>,
    sessions: Sessions,
}

impl RemoteDesktopPortal {
    pub fn new(
        connection: gio::DBusConnection,
        grants: Rc<Grants>,
        sessions: Sessions,
    ) -> Rc<Self> {
        Rc::new(Self {
            connection,
            grants,
            sessions,
        })
    }

    pub fn register(self: &Rc<Self>) -> anyhow::Result<gio::RegistrationId> {
        let portal = self.clone();
        register(
            &self.connection,
            XML,
            REMOTE_DESKTOP,
            move |method, parameters, invocation| portal.call(method, &parameters, invocation),
            &[("AvailableDeviceTypes", ALL_DEVICES), ("version", VERSION)],
        )
    }

    fn call(
        self: &Rc<Self>,
        method: &str,
        parameters: &Variant,
        invocation: gio::DBusMethodInvocation,
    ) {
        match method {
            "CreateSession" => match parameters.get::<(Handle, Handle, String, Results)>() {
                Some((_, handle, app_id, _)) => {
                    let remote = Remote {
                        devices: ALL_DEVICES,
                        sources_selected: false,
                        helper: None,
                        input: None,
                        clipboard_requested: false,
                        clipboard: None,
                    };
                    session::create(
                        &self.connection,
                        &self.sessions,
                        handle.as_str(),
                        app_id,
                        Some(remote),
                        invocation,
                    );
                }
                None => unknown(invocation, method),
            },
            "SelectDevices" => match parameters.get::<(Handle, Handle, String, Results)>() {
                Some((_, handle, _, options)) => {
                    let code = self.select(handle.as_str(), &options);
                    respond(invocation, code, Results::new());
                }
                None => unknown(invocation, method),
            },
            "Start" => match parameters.get::<(Handle, Handle, String, String, Results)>() {
                Some((handle, session, ..)) => {
                    let portal = self.clone();
                    glib::spawn_future_local(async move {
                        let (code, results) = portal.start(handle.as_str(), session.as_str()).await;
                        respond(invocation, code, results);
                    });
                }
                None => unknown(invocation, method),
            },
            "ConnectToEIS" => match parameters.get::<(Handle, String, Results)>() {
                Some((handle, ..)) => self.connect_to_eis(handle.as_str(), invocation),
                None => unknown(invocation, method),
            },
            _ => {
                self.notify(method, parameters);
                invocation.return_value(None);
            }
        }
    }

    fn select(&self, handle: &str, options: &Results) -> u32 {
        let mut sessions = self.sessions.borrow_mut();
        let Some(session) = sessions.get_mut(handle) else {
            return ENDED;
        };
        let Some(remote) = session.remote.as_mut() else {
            return ENDED;
        };
        remote.devices = option::<u32>(options, "types").unwrap_or(ALL_DEVICES) & ALL_DEVICES;
        session.persist = option::<u32>(options, "persist_mode").unwrap_or(0);
        session.remembered = options.get("restore_data").and_then(Remembered::read);
        SUCCESS
    }

    async fn start(&self, handle: &str, session_handle: &str) -> (u32, Results) {
        let sources_selected = match self.sessions.borrow().get(session_handle) {
            Some(Session {
                remote: Some(remote),
                ..
            }) => remote.sources_selected,
            _ => return (ENDED, Results::new()),
        };
        let Some(mut wanted) = session::begin(&self.sessions, session_handle) else {
            return (ENDED, Results::new());
        };
        if !sources_selected {
            wanted.types = 0;
        }
        let outcome = async {
            let mut shared = session::share(
                &self.connection,
                &self.grants,
                &self.sessions,
                handle,
                session_handle,
                &wanted,
                Kind::Control,
            )
            .await?;
            if !shared.confirmed || (sources_selected && shared.streams.is_empty()) {
                return Ok(None);
            }
            let shown: Vec<_> = shared.streams.iter().map(|stream| stream.shown()).collect();
            let helper = RemoteInput::start(&shown).await?;
            let input = Input::connect(helper.connect(shared.devices)?)?;
            let live = shared
                .begin(&self.grants, &wanted.app_id, Kind::Control)
                .await;
            anyhow::Ok(Some((shared, helper, input, live)))
        };
        let outcome = outcome.await;
        let clipboard = match &outcome {
            Ok(Some((shared, ..))) if shared.clipboard => self.share_clipboard(session_handle),
            _ => None,
        };
        let mut sessions = self.sessions.borrow_mut();
        let Some(session) = sessions.get_mut(session_handle) else {
            return (ENDED, Results::new());
        };
        session.starting = false;
        match outcome {
            Ok(None) => (CANCELLED, Results::new()),
            Ok(Some((mut shared, helper, input, live))) => {
                for process in shared
                    .streams
                    .iter()
                    .map(|stream| &stream.process)
                    .chain([&helper.process])
                {
                    session::watch(&self.sessions, session_handle, process);
                }
                let listed: Vec<(u32, Results)> =
                    shared.streams.iter().map(session::described).collect();
                session.streams = std::mem::take(&mut shared.streams);
                session.live = live;
                let remote = session.remote.as_mut().expect("checked when starting");
                remote.devices = shared.devices;
                remote.helper = Some(helper);
                remote.input = Some(input);
                let clipboard_enabled = clipboard.is_some();
                remote.clipboard = clipboard;
                let mut results = Results::from([
                    ("devices".into(), shared.devices.to_variant()),
                    ("clipboard_enabled".into(), clipboard_enabled.to_variant()),
                ]);
                if !listed.is_empty() {
                    results.insert("streams".into(), listed.to_variant());
                }
                session::persisted(session, &shared, &mut results);
                (SUCCESS, results)
            }
            Err(error) => {
                eprintln!(
                    "luft-portal: couldn't let {} control the computer: {error}",
                    wanted.app_id
                );
                (ENDED, Results::new())
            }
        }
    }

    fn share_clipboard(&self, session_handle: &str) -> Option<Clipboard> {
        let requested = self
            .sessions
            .borrow()
            .get(session_handle)
            .and_then(|session| session.remote.as_ref())
            .is_some_and(|remote| remote.clipboard_requested);
        if !requested {
            return None;
        }
        Clipboard::connect(&self.connection, &self.sessions, session_handle)
            .inspect_err(|error| eprintln!("luft-portal: couldn't share the clipboard: {error}"))
            .ok()
    }

    fn connect_to_eis(&self, handle: &str, invocation: gio::DBusMethodInvocation) {
        let connected = self.sessions.borrow().get(handle).and_then(|session| {
            let remote = session.remote.as_ref()?;
            remote.helper.as_ref()?.connect(remote.devices).ok()
        });
        let Some(socket) = connected else {
            return invocation.return_dbus_error(
                "org.freedesktop.DBus.Error.Failed",
                "the session isn't controlling the computer",
            );
        };
        let sockets = gio::UnixFDList::from_array([socket]);
        let reply = (glib::variant::Handle(0),).to_variant();
        invocation.return_value_with_unix_fd_list(Some(&reply), Some(&sockets));
    }

    fn notify(&self, method: &str, parameters: &Variant) {
        let Some(handle) = parameters
            .try_child_value(0)
            .and_then(|value| value.get::<Handle>())
        else {
            return;
        };
        let sessions = self.sessions.borrow();
        let Some(session) = sessions.get(handle.as_str()) else {
            return;
        };
        let Some(remote) = &session.remote else {
            return;
        };
        let Some(input) = &remote.input else {
            return;
        };
        let allowed = |device: u32| remote.devices & device != 0;
        let mapping = |node: u32| {
            session
                .streams
                .iter()
                .find(|stream| stream.node == node)
                .map(|stream| stream.mapping_id.as_str())
        };
        match method {
            "NotifyPointerMotion" if allowed(POINTER) => {
                if let Some((_, _, dx, dy)) = parameters.get::<(Handle, Results, f64, f64)>() {
                    input.motion(dx, dy);
                }
            }
            "NotifyPointerMotionAbsolute" if allowed(POINTER) => {
                if let Some((_, _, node, x, y)) =
                    parameters.get::<(Handle, Results, u32, f64, f64)>()
                    && let Some(mapping) = mapping(node)
                {
                    input.motion_absolute(mapping, x, y);
                }
            }
            "NotifyPointerButton" if allowed(POINTER) => {
                if let Some((_, _, button, state)) = parameters.get::<(Handle, Results, i32, u32)>()
                {
                    input.button(button as u32, state != 0);
                }
            }
            "NotifyPointerAxis" if allowed(POINTER) => {
                if let Some((_, options, dx, dy)) = parameters.get::<(Handle, Results, f64, f64)>()
                {
                    input.axis(dx, dy, option::<bool>(&options, "finish").unwrap_or(false));
                }
            }
            "NotifyPointerAxisDiscrete" if allowed(POINTER) => {
                if let Some((_, _, axis, steps)) = parameters.get::<(Handle, Results, u32, i32)>() {
                    input.axis_discrete(axis == 1, steps);
                }
            }
            "NotifyKeyboardKeycode" if allowed(KEYBOARD) => {
                if let Some((_, _, key, state)) = parameters.get::<(Handle, Results, i32, u32)>() {
                    input.key(key as u32, state != 0);
                }
            }
            "NotifyKeyboardKeysym" if allowed(KEYBOARD) => {
                if let Some((_, _, keysym, state)) = parameters.get::<(Handle, Results, i32, u32)>()
                {
                    input.keysym(keysym as u32, state != 0);
                }
            }
            "NotifyTouchDown" | "NotifyTouchMotion" if allowed(TOUCHSCREEN) => {
                if let Some((_, _, node, slot, x, y)) =
                    parameters.get::<(Handle, Results, u32, u32, f64, f64)>()
                    && let Some(mapping) = mapping(node)
                {
                    if method == "NotifyTouchDown" {
                        input.touch_down(mapping, slot, x, y);
                    } else {
                        input.touch_motion(mapping, slot, x, y);
                    }
                }
            }
            "NotifyTouchUp" if allowed(TOUCHSCREEN) => {
                if let Some((_, _, slot)) = parameters.get::<(Handle, Results, u32)>() {
                    input.touch_up(slot);
                }
            }
            _ => {}
        }
    }
}
