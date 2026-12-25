use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use gio::glib::{self, Variant};
use gio::prelude::*;

use super::grants::{self, Grants, Kind, Live};
use super::kestrel::{CursorMode, RemoteInput, Stream};
use super::picker::{self, Choice, DISPLAYS, Purpose, Source, WINDOWS};
use crate::portal::{ENDED, Exported, Results, SUCCESS, respond};
use crate::remote::{Clipboard, Input};

const VENDOR: &str = "Luft";
const DATA_VERSION: u32 = 2;
const PERSIST_UNTIL_QUIT: u32 = 1;
const PERSIST_UNTIL_REVOKED: u32 = 2;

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
    pub live: Option<Live>,
    pub exported: Exported,
}

#[derive(Clone, Default)]
pub struct Remembered {
    pub grant: String,
    pub devices: u32,
    pub clipboard: bool,
    pub sources: Vec<Source>,
}

impl Remembered {
    pub fn read(data: &Variant) -> Option<Self> {
        let (vendor, version, data): (String, u32, Variant) = data.get()?;
        if vendor != VENDOR || version != DATA_VERSION {
            return None;
        }
        let (grant, devices, clipboard, sources): (
            String,
            u32,
            bool,
            Vec<(String, String, String)>,
        ) = data.get()?;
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
        Some(Self {
            grant,
            devices,
            clipboard,
            sources,
        })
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
        let data = (self.grant.as_str(), self.devices, self.clipboard, sources).to_variant();
        (VENDOR, DATA_VERSION, data).to_variant()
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
            live: None,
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
    pub persist: u32,
    pub devices: u32,
    pub clipboard: bool,
}

pub struct Shared {
    pub streams: Vec<Stream>,
    pub confirmed: bool,
    pub devices: u32,
    pub clipboard: bool,
    pub keep: bool,
    pub persist: u32,
    pub grant: Option<String>,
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
        persist: session.persist,
        devices: session.remote.as_ref().map_or(0, |remote| remote.devices),
        clipboard: session
            .remote
            .as_ref()
            .is_some_and(|remote| remote.clipboard_requested),
    })
}

async fn restore(grants: &Grants, wanted: &Wanted, kind: Kind) -> Option<Shared> {
    let remembered = wanted.remembered.as_ref()?;
    if wanted.persist == 0 || (wanted.types != 0 && remembered.sources.is_empty()) {
        return None;
    }
    let (grant, app_id) = (&remembered.grant, &wanted.app_id);
    let until_quit =
        wanted.persist == PERSIST_UNTIL_QUIT && grants.remembers_until_quit(grant, app_id, kind);
    if !until_quit && !grants.remembers_until_revoked(grant, app_id, kind).await {
        return None;
    }
    let mut streams = Vec::new();
    if wanted.types != 0 {
        for source in &remembered.sources {
            streams.push(Stream::start(source.clone(), wanted.cursor).await.ok()?);
        }
    }
    Some(Shared {
        streams,
        confirmed: true,
        devices: remembered.devices & wanted.devices,
        clipboard: remembered.clipboard && wanted.clipboard,
        keep: true,
        persist: wanted.persist,
        grant: Some(remembered.grant.clone()),
    })
}

/// Shares what the app is allowed to again, or asks what to share, which
/// devices it may use and whether to remember that.
pub async fn share(
    connection: &gio::DBusConnection,
    grants: &Grants,
    sessions: &Sessions,
    handle: &str,
    session_handle: &str,
    wanted: &Wanted,
    kind: Kind,
) -> anyhow::Result<Shared> {
    if let Some(shared) = restore(grants, wanted, kind).await {
        return Ok(shared);
    }
    let request_connection = connection.clone();
    let request = handle.to_owned();
    let _request = Exported::request(connection, handle, move || {
        picker::cancel(&request_connection, &request)
    })?;
    let row_shown = wanted.persist == PERSIST_UNTIL_REVOKED;
    let purpose = match kind {
        Kind::Screen => Purpose::Screencast,
        Kind::Control => Purpose::Remote,
    };
    let choice = Choice {
        multiple: wanted.multiple,
        devices: wanted.devices,
        clipboard: wanted.clipboard,
        remember: row_shown.then_some(matches!(kind, Kind::Screen)),
        ..Choice::sources(handle, &wanted.app_id, purpose, wanted.types)
    };
    let chosen = picker::choose(connection, choice).await?;
    let mut streams = Vec::new();
    for source in chosen.sources {
        if !sessions.borrow().contains_key(session_handle) {
            return Ok(Shared::refused());
        }
        streams.push(Stream::start(source, wanted.cursor).await?);
    }
    if chosen.confirmed
        && let Some(remembered) = &wanted.remembered
    {
        grants.forget(&remembered.grant).await;
    }
    let keep = wanted.persist != 0 && (!row_shown || chosen.remember);
    Ok(Shared {
        streams,
        confirmed: chosen.confirmed,
        devices: chosen.devices,
        clipboard: chosen.clipboard,
        keep,
        persist: wanted.persist,
        grant: None,
    })
}

impl Shared {
    fn refused() -> Self {
        Self {
            streams: Vec::new(),
            confirmed: false,
            devices: 0,
            clipboard: false,
            keep: false,
            persist: 0,
            grant: None,
        }
    }

    /// Remembers the choice when it's kept and shows that the app shares
    /// now, giving back the use to keep while it does.
    pub async fn begin(&mut self, grants: &Grants, app_id: &str, kind: Kind) -> Option<Live> {
        if self.keep && self.grant.is_none() {
            if self.persist == PERSIST_UNTIL_QUIT {
                self.grant = Some(grants.remember_until_quit(app_id, kind));
            } else {
                match grants.remember_until_revoked(app_id, kind).await {
                    Ok(grant) => self.grant = Some(grant),
                    Err(error) => {
                        eprintln!("luft-portal: the choice for {app_id} isn't remembered: {error}");
                        self.keep = false;
                    }
                }
            }
        }
        grants.begin(app_id, kind, self.grant.as_deref()).await
    }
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

pub fn persisted(session: &Session, shared: &Shared, results: &mut Results) {
    let Some(grant) = shared.grant.as_ref().filter(|_| shared.keep) else {
        return;
    };
    let remembered = Remembered {
        grant: grant.clone(),
        devices: session.remote.as_ref().map_or(0, |remote| remote.devices),
        clipboard: shared.clipboard,
        sources: session.streams.iter().map(Stream::shown).collect(),
    };
    results.insert("persist_mode".into(), session.persist.to_variant());
    results.insert("restore_data".into(), remembered.written());
}

/// Closes the sessions whose sharing the person took back in Settings.
pub fn follow_revoked(
    connection: &gio::DBusConnection,
    grants: &Rc<Grants>,
    sessions: &Sessions,
) -> gio::SignalSubscription {
    let grants = grants.clone();
    let known = Rc::downgrade(sessions);
    grants::follow_revoked(connection, move |id| {
        let Some(sessions) = known.upgrade() else {
            return;
        };
        let handle = sessions.borrow().iter().find_map(|(handle, session)| {
            session
                .live
                .as_ref()
                .is_some_and(|live| live.id == id)
                .then(|| handle.clone())
        });
        let ended = handle.and_then(|handle| sessions.borrow_mut().remove(&handle));
        if let Some(session) = ended {
            if let Some(grant) = session.live.as_ref().and_then(|live| live.grant.as_ref()) {
                grants.forget_until_quit(grant);
            }
            session.exported.announce_closed();
        }
    })
}
