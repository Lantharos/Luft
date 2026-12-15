use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::{Rc, Weak};

use gio::glib::{self, Variant};
use gio::prelude::*;

use super::kestrel::Stream;
use super::picker::{self, Choice, DISPLAYS, Purpose, WINDOWS};
use crate::portal::{
    CANCELLED, ENDED, Exported, Results, SUCCESS, option, register, respond, unknown,
};

const SCREEN_CAST: &str = "org.freedesktop.impl.portal.ScreenCast";
const VERSION: u32 = 5;
const HIDDEN_CURSOR: u32 = 1;
const EMBEDDED_CURSOR: u32 = 2;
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

struct Wanted {
    app_id: String,
    types: u32,
    multiple: bool,
    cursor: bool,
}

struct Session {
    app_id: String,
    types: u32,
    multiple: bool,
    cursor: bool,
    starting: bool,
    streams: Vec<Stream>,
    exported: Exported,
}

pub struct ScreenCastPortal {
    connection: gio::DBusConnection,
    sessions: RefCell<HashMap<String, Session>>,
}

impl ScreenCastPortal {
    pub fn new(connection: gio::DBusConnection) -> Rc<Self> {
        Rc::new(Self {
            connection,
            sessions: RefCell::default(),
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
                ("AvailableCursorModes", HIDDEN_CURSOR | EMBEDDED_CURSOR),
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
                Some((_, session, app_id, _)) => self.create(session.as_str(), app_id, invocation),
                None => unknown(invocation, method),
            },
            "SelectSources" => match parameters.get::<(Handle, Handle, String, Results)>() {
                Some((_, session, _, options)) => {
                    let code = self.select(session.as_str(), &options);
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

    fn create(
        self: &Rc<Self>,
        handle: &str,
        app_id: String,
        invocation: gio::DBusMethodInvocation,
    ) {
        let portal = Rc::downgrade(self);
        let path = handle.to_owned();
        let exported = Exported::session(&self.connection, handle, move || {
            if let Some(portal) = portal.upgrade() {
                portal.sessions.borrow_mut().remove(&path);
            }
        });
        let exported = match exported {
            Ok(exported) => exported,
            Err(error) => {
                eprintln!("luft-portal: couldn't start sharing with {app_id}: {error}");
                return respond(invocation, ENDED, Results::new());
            }
        };
        self.sessions.borrow_mut().insert(
            handle.to_owned(),
            Session {
                app_id,
                types: DISPLAYS,
                multiple: false,
                cursor: false,
                starting: false,
                streams: Vec::new(),
                exported,
            },
        );
        respond(invocation, SUCCESS, Results::new());
    }

    fn select(&self, handle: &str, options: &Results) -> u32 {
        let mut sessions = self.sessions.borrow_mut();
        let Some(session) = sessions.get_mut(handle) else {
            return ENDED;
        };
        let types = option::<u32>(options, "types").unwrap_or(DISPLAYS) & (DISPLAYS | WINDOWS);
        if types == 0 {
            return ENDED;
        }
        session.types = types;
        session.multiple = option::<bool>(options, "multiple").unwrap_or(false);
        session.cursor = option::<u32>(options, "cursor_mode") == Some(EMBEDDED_CURSOR);
        SUCCESS
    }

    async fn start(self: &Rc<Self>, handle: &str, session_handle: &str) -> (u32, Results) {
        let Some(wanted) = self.begin(session_handle) else {
            return (ENDED, Results::new());
        };
        let outcome = self.share(handle, session_handle, &wanted).await;
        let mut sessions = self.sessions.borrow_mut();
        let Some(session) = sessions.get_mut(session_handle) else {
            return (ENDED, Results::new());
        };
        session.starting = false;
        match outcome {
            Ok(streams) if streams.is_empty() => (CANCELLED, Results::new()),
            Ok(streams) => {
                let listed: Vec<(u32, Results)> = streams.iter().map(described).collect();
                for stream in &streams {
                    self.watch(session_handle, &stream.process);
                }
                session.streams = streams;
                (
                    SUCCESS,
                    Results::from([("streams".into(), listed.to_variant())]),
                )
            }
            Err(error) => {
                eprintln!(
                    "luft-portal: couldn't share the screen with {}: {error}",
                    wanted.app_id
                );
                (ENDED, Results::new())
            }
        }
    }

    fn begin(&self, handle: &str) -> Option<Wanted> {
        let mut sessions = self.sessions.borrow_mut();
        let session = sessions.get_mut(handle)?;
        if session.starting || !session.streams.is_empty() {
            return None;
        }
        session.starting = true;
        Some(Wanted {
            app_id: session.app_id.clone(),
            types: session.types,
            multiple: session.multiple,
            cursor: session.cursor,
        })
    }

    async fn share(
        &self,
        handle: &str,
        session_handle: &str,
        wanted: &Wanted,
    ) -> anyhow::Result<Vec<Stream>> {
        let connection = self.connection.clone();
        let request = handle.to_owned();
        let _request = Exported::request(&self.connection, handle, move || {
            picker::cancel(&connection, &request)
        })?;
        let choice = Choice {
            request: handle,
            app_id: &wanted.app_id,
            purpose: Purpose::Screencast,
            types: wanted.types,
            multiple: wanted.multiple,
        };
        let mut streams = Vec::new();
        for source in picker::choose(&self.connection, choice).await? {
            if !self.sessions.borrow().contains_key(session_handle) {
                return Ok(Vec::new());
            }
            streams.push(Stream::start(source, wanted.cursor).await?);
        }
        Ok(streams)
    }

    fn watch(self: &Rc<Self>, handle: &str, process: &gio::Subprocess) {
        let portal: Weak<Self> = Rc::downgrade(self);
        let handle = handle.to_owned();
        let waited = process.wait_future();
        glib::spawn_future_local(async move {
            let _ = waited.await;
            let Some(portal) = portal.upgrade() else {
                return;
            };
            let ended = portal.sessions.borrow_mut().remove(&handle);
            if let Some(session) = ended {
                session.exported.announce_closed();
            }
        });
    }
}

fn described(stream: &Stream) -> (u32, Results) {
    (
        stream.node,
        Results::from([
            ("source_type".into(), stream.source.kind().to_variant()),
            ("size".into(), stream.size.to_variant()),
        ]),
    )
}
