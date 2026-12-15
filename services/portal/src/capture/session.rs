use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use gio::glib::{self, Variant};
use gio::prelude::*;

use super::kestrel::{CursorMode, RemoteInput, Stream};
use super::picker::{self, Choice, DISPLAYS, Purpose, Source, WINDOWS};
use crate::portal::{ENDED, Exported, Results, SUCCESS, respond};
use crate::remote::{Clipboard, Input};

const VENDOR: &str = "Luft";
const DATA_VERSION: u32 = 1;

pub struct Remote {
    pub devices: u32,
    pub sources_selected: bool,
    pub helper: Option<RemoteInput>,
    pub input: Option<Input>,
    pub clipboard_requested: bool,
    pub clipboard: Option<Clipboard>,
}

pub struct Session {
    pub app_id: String,
    pub types: u32,
    pub multiple: bool,
    pub cursor: CursorMode,
    pub remembered: Option<Remembered>,
    pub persist: u32,
    pub starting: bool,
    pub streams: Vec<Stream>,
    pub remote: Option<Remote>,
    pub exported: Exported,
}

#[derive(Clone, Default)]
pub struct Remembered {
    pub devices: u32,
    pub sources: Vec<Source>,
}

impl Remembered {
    pub fn read(data: &Variant) -> Option<Self> {
        let (vendor, version, data): (String, u32, Variant) = data.get()?;
        if vendor != VENDOR || version != DATA_VERSION {
            return None;
        }
        let (devices, sources): (u32, Vec<(String, String, String)>) = data.get()?;
        let sources = sources
            .into_iter()
            .map(|(kind, first, second)| match kind.as_str() {
                "output" => Some(Source::Display(first)),
                "window" => Some(Source::Remembered {
                    app_id: first,
                    title: second,
                }),
                _ => None,
            })
            .collect::<Option<Vec<_>>>()?;
        Some(Self { devices, sources })
    }

    pub fn written(&self) -> Variant {
        let sources: Vec<(String, String, String)> = self
            .sources
            .iter()
            .map(|source| match source {
                Source::Display(name) => ("output".into(), name.clone(), String::new()),
                Source::Window { app_id, title, .. } | Source::Remembered { app_id, title } => {
                    ("window".into(), app_id.clone(), title.clone())
                }
            })
            .collect();
        (VENDOR, DATA_VERSION, (self.devices, sources).to_variant()).to_variant()
    }
}

pub type Sessions = Rc<RefCell<HashMap<String, Session>>>;

pub fn create(
    connection: &gio::DBusConnection,
    sessions: &Sessions,
    handle: &str,
    app_id: String,
    remote: Option<Remote>,
    invocation: gio::DBusMethodInvocation,
) {
    let known = Rc::downgrade(sessions);
    let path = handle.to_owned();
    let exported = Exported::session(connection, handle, move || {
        if let Some(sessions) = known.upgrade() {
            sessions.borrow_mut().remove(&path);
        }
    });
    let exported = match exported {
        Ok(exported) => exported,
        Err(error) => {
            eprintln!("luft-portal: couldn't start a session for {app_id}: {error}");
            return respond(invocation, ENDED, Results::new());
        }
    };
    sessions.borrow_mut().insert(
        handle.to_owned(),
        Session {
            app_id,
            types: DISPLAYS,
            multiple: false,
            cursor: CursorMode::Hidden,
            remembered: None,
            persist: 0,
            starting: false,
            streams: Vec::new(),
            remote,
            exported,
        },
    );
    respond(invocation, SUCCESS, Results::new());
}

pub struct Wanted {
    pub app_id: String,
    pub types: u32,
    pub multiple: bool,
    pub cursor: CursorMode,
    pub remembered: Option<Remembered>,
}

pub fn begin(sessions: &Sessions, handle: &str) -> Option<Wanted> {
    let mut sessions = sessions.borrow_mut();
    let session = sessions.get_mut(handle)?;
    if session.starting || !session.streams.is_empty() {
        return None;
    }
    session.starting = true;
    Some(Wanted {
        app_id: session.app_id.clone(),
        types: session.types & (DISPLAYS | WINDOWS),
        multiple: session.multiple,
        cursor: session.cursor,
        remembered: session.remembered.clone(),
    })
}

pub async fn restore(wanted: &Wanted) -> Option<Vec<Stream>> {
    let sources = &wanted.remembered.as_ref()?.sources;
    if sources.is_empty() {
        return None;
    }
    let mut streams = Vec::new();
    for source in sources {
        streams.push(Stream::start(source.clone(), wanted.cursor).await.ok()?);
    }
    Some(streams)
}

pub async fn share(
    connection: &gio::DBusConnection,
    sessions: &Sessions,
    handle: &str,
    session_handle: &str,
    wanted: &Wanted,
    purpose: Purpose,
) -> anyhow::Result<Vec<Stream>> {
    if let Some(streams) = restore(wanted).await {
        return Ok(streams);
    }
    let request_connection = connection.clone();
    let request = handle.to_owned();
    let _request = Exported::request(connection, handle, move || {
        picker::cancel(&request_connection, &request)
    })?;
    let choice = Choice {
        request: handle,
        app_id: &wanted.app_id,
        purpose,
        types: wanted.types,
        multiple: wanted.multiple,
    };
    let mut streams = Vec::new();
    for source in picker::choose(connection, choice).await? {
        if !sessions.borrow().contains_key(session_handle) {
            return Ok(Vec::new());
        }
        streams.push(Stream::start(source, wanted.cursor).await?);
    }
    Ok(streams)
}

pub fn watch(sessions: &Sessions, handle: &str, process: &gio::Subprocess) {
    let known = Rc::downgrade(sessions);
    let handle = handle.to_owned();
    let waited = process.wait_future();
    glib::spawn_future_local(async move {
        let _ = waited.await;
        let Some(sessions) = known.upgrade() else {
            return;
        };
        let ended = sessions.borrow_mut().remove(&handle);
        if let Some(session) = ended {
            session.exported.announce_closed();
        }
    });
}

pub fn described(stream: &Stream) -> (u32, Results) {
    (
        stream.node,
        Results::from([
            ("source_type".into(), stream.source.kind().to_variant()),
            ("size".into(), stream.size.to_variant()),
            ("mapping_id".into(), stream.mapping_id.to_variant()),
            ("pipewire-serial".into(), stream.serial.to_variant()),
        ]),
    )
}

pub fn persisted(session: &Session, results: &mut Results) {
    if session.persist == 0 {
        return;
    }
    let remembered = Remembered {
        devices: session.remote.as_ref().map_or(0, |remote| remote.devices),
        sources: session.streams.iter().map(Stream::shown).collect(),
    };
    results.insert("persist_mode".into(), session.persist.to_variant());
    results.insert("restore_data".into(), remembered.written());
}
