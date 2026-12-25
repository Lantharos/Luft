use std::collections::HashMap;
use std::pin::{Pin, pin};
use std::time::Duration;

use futures_util::future::{Either, select};
use futures_util::{Stream, StreamExt, stream};
use tokio::sync::mpsc;
use tokio::time::{Instant, timeout_at};
use zbus::message::Type;
use zbus::{Connection, MatchRule, Message, MessageStream, OwnedObjectPath, OwnedVariant, Proxy};

use crate::failed;

const SETTLE: Duration = Duration::from_millis(120);
const MAX_DELAY: Duration = Duration::from_millis(600);

type Properties = HashMap<String, OwnedVariant>;
type Managed = HashMap<OwnedObjectPath, HashMap<String, Properties>>;

pub struct Objects(HashMap<String, HashMap<String, Properties>>);

#[derive(Clone, Copy)]
pub struct Object<'a> {
    pub path: &'a str,
    properties: &'a Properties,
}

impl Objects {
    pub async fn fetch(connection: &Connection, service: &str, root: &str) -> Result<Self, String> {
        let manager = Proxy::new(
            connection,
            service,
            root,
            "org.freedesktop.DBus.ObjectManager",
        )
        .await
        .map_err(failed)?;
        let managed: Managed = manager
            .call("GetManagedObjects", &())
            .await
            .map_err(failed)?;
        Ok(Self(
            managed
                .into_iter()
                .map(|(path, interfaces)| (path.to_string(), interfaces))
                .collect(),
        ))
    }

    pub fn get(&self, path: &str, interface: &str) -> Option<Object<'_>> {
        let (path, interfaces) = self.0.get_key_value(path)?;
        Some(Object {
            path,
            properties: interfaces.get(interface)?,
        })
    }

    pub fn implementing<'a>(&'a self, interface: &'a str) -> impl Iterator<Item = Object<'a>> {
        self.0.iter().filter_map(move |(path, interfaces)| {
            Some(Object {
                path,
                properties: interfaces.get(interface)?,
            })
        })
    }
}

impl Object<'_> {
    pub fn get<T: TryFrom<OwnedVariant>>(&self, name: &str) -> Option<T> {
        self.properties.get(name)?.try_clone().ok()?.try_into().ok()
    }

    pub fn flag(&self, name: &str) -> bool {
        self.get(name).unwrap_or(false)
    }

    pub fn link(&self, name: &str) -> Option<String> {
        self.get::<OwnedObjectPath>(name)
            .map(|path| path.to_string())
            .filter(|path| path != "/")
    }
}

pub type Signals = Pin<Box<dyn Stream<Item = zbus::Result<Message>> + Send>>;

/// Every signal `sender` sends from an object under `root`. They're taken off
/// the connection as they come, so a caller waiting for a reply on it gets
/// one however many signals arrive meanwhile.
pub async fn signals(connection: &Connection, sender: &str, root: &str) -> Result<Signals, String> {
    let rule = MatchRule::builder()
        .msg_type(Type::Signal)
        .sender(sender)
        .path_namespace(root)
        .build()
        .map_err(failed)?;
    let mut messages = MessageStream::for_match_rule(rule, connection, None)
        .await
        .map_err(failed)?;
    let (kept, signals) = mpsc::unbounded_channel();
    tokio::spawn(async move {
        let mut unwanted = pin!(kept.closed());
        while let Either::Right((Some(message), _)) =
            select(unwanted.as_mut(), messages.next()).await
        {
            if kept.send(message).is_err() {
                break;
            }
        }
    });
    Ok(Box::pin(stream::unfold(
        signals,
        |mut signals| async move { signals.recv().await.map(|message| (message, signals)) },
    )))
}

/// Waits for the next change, then for the burst it starts to quiet down,
/// so a refresh follows a flurry of changes once. False once the changes end.
pub async fn settle<S: Stream + Unpin>(changes: &mut S) -> bool {
    Settling::new(changes).settle().await
}

/// Changes to [`settle`] in a `select!`: a change that was seen when the wait
/// is dropped counts for the next one.
pub struct Settling<S> {
    changes: S,
    deadline: Option<Instant>,
}

impl<S: Stream + Unpin> Settling<S> {
    pub fn new(changes: S) -> Self {
        Self {
            changes,
            deadline: None,
        }
    }

    pub async fn settle(&mut self) -> bool {
        let deadline = match self.deadline {
            Some(deadline) => deadline,
            None => {
                if self.changes.next().await.is_none() {
                    return false;
                }
                *self.deadline.insert(Instant::now() + MAX_DELAY)
            }
        };
        while let Ok(Some(_)) =
            timeout_at((Instant::now() + SETTLE).min(deadline), self.changes.next()).await
        {}
        self.deadline = None;
        true
    }
}
