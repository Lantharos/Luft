use std::rc::Rc;

use gio::glib::{self, Variant};
use gio::prelude::*;

use super::grants::{Grants, Kind};
use super::kestrel::CursorMode;
use super::picker::{DISPLAYS, WINDOWS};
use super::session::{self, Remembered, Sessions};
use crate::portal::{CANCELLED, ENDED, Results, SUCCESS, option, register, respond, unknown};

const SCREEN_CAST: &str = "org.freedesktop.impl.portal.ScreenCast";
const VERSION: u32 = 6;
const HIDDEN_CURSOR: u32 = 1;
const EMBEDDED_CURSOR: u32 = 2;
const METADATA_CURSOR: u32 = 4;
const XML: &str = r#"<node><interface name="org.freedesktop.impl.portal.ScreenCast">
  <method name="CreateSession">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="SelectSources">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <method name="Start">
    <arg type="o" direction="in"/><arg type="o" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/>
    <arg type="u" direction="out"/><arg type="a{sv}" direction="out"/>
  </method>
  <property name="AvailableSourceTypes" type="u" access="read"/>
  <property name="AvailableCursorModes" type="u" access="read"/>
  <property name="version" type="u" access="read"/>
</interface></node>"#;

type Handle = glib::variant::ObjectPath;

pub struct ScreenCastPortal {
    connection: gio::DBusConnection,
    grants: Rc<Grants>,
    sessions: Sessions,
}

impl ScreenCastPortal {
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
            SCREEN_CAST,
            move |method, parameters, invocation| portal.call(method, &parameters, invocation),
            &[
                ("AvailableSourceTypes", DISPLAYS | WINDOWS),
                (
                    "AvailableCursorModes",
                    HIDDEN_CURSOR | EMBEDDED_CURSOR | METADATA_CURSOR,
                ),
                ("version", VERSION),
            ],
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
                Some((_, handle, app_id, _)) => session::create(
                    &self.connection,
                    &self.sessions,
                    handle.as_str(),
                    app_id,
                    None,
                    invocation,
                ),
                None => unknown(invocation, method),
            },
            "SelectSources" => match parameters.get::<(Handle, Handle, String, Results)>() {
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
            _ => unknown(invocation, method),
        }
    }

    fn select(&self, handle: &str, options: &Results) -> u32 {
        let mut sessions = self.sessions.borrow_mut();
        let Some(session) = sessions.get_mut(handle) else {
            return ENDED;
        };
        let types = option::<u32>(options, "types").unwrap_or(DISPLAYS) & (DISPLAYS | WINDOWS);
        let cursor = match option::<u32>(options, "cursor_mode").unwrap_or(HIDDEN_CURSOR) {
            HIDDEN_CURSOR => CursorMode::Hidden,
            EMBEDDED_CURSOR => CursorMode::Embedded,
            METADATA_CURSOR => CursorMode::Metadata,
            _ => return ENDED,
        };
        if types == 0 {
            return ENDED;
        }
        session.types = types;
        session.multiple = option::<bool>(options, "multiple").unwrap_or(false);
        session.cursor = cursor;
        if let Some(remote) = session.remote.as_mut() {
            remote.sources_selected = true;
        } else {
            session.persist = option::<u32>(options, "persist_mode").unwrap_or(0);
            session.remembered = options.get("restore_data").and_then(Remembered::read);
        }
        SUCCESS
    }

    async fn start(&self, handle: &str, session_handle: &str) -> (u32, Results) {
        let remote = self
            .sessions
            .borrow()
            .get(session_handle)
            .is_some_and(|session| session.remote.is_some());
        if remote {
            return (ENDED, Results::new());
        }
        let Some(wanted) = session::begin(&self.sessions, session_handle) else {
            return (ENDED, Results::new());
        };
        let outcome = session::share(
            &self.connection,
            &self.grants,
            &self.sessions,
            handle,
            session_handle,
            &wanted,
            Kind::Screen,
        )
        .await;
        let mut outcome = match outcome {
            Ok(shared) if shared.streams.is_empty() => {
                self.stop_starting(session_handle);
                return (CANCELLED, Results::new());
            }
            Ok(shared) => shared,
            Err(error) => {
                eprintln!(
                    "luft-portal: couldn't share the screen with {}: {error}",
                    wanted.app_id
                );
                self.stop_starting(session_handle);
                return (ENDED, Results::new());
            }
        };
        let live = outcome
            .begin(&self.grants, &wanted.app_id, Kind::Screen)
            .await;
        let mut sessions = self.sessions.borrow_mut();
        let Some(session) = sessions.get_mut(session_handle) else {
            return (ENDED, Results::new());
        };
        session.starting = false;
        for stream in &outcome.streams {
            session::watch(&self.sessions, session_handle, &stream.process);
        }
        let listed: Vec<(u32, Results)> = outcome.streams.iter().map(session::described).collect();
        session.streams = std::mem::take(&mut outcome.streams);
        session.live = live;
        let mut results = Results::from([("streams".into(), listed.to_variant())]);
        session::persisted(session, &outcome, &mut results);
        (SUCCESS, results)
    }

    fn stop_starting(&self, session_handle: &str) {
        if let Some(session) = self.sessions.borrow_mut().get_mut(session_handle) {
            session.starting = false;
        }
    }
}
