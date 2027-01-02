use std::borrow::Cow;
use std::collections::BTreeMap;
use std::os::fd::{AsFd, BorrowedFd, OwnedFd};
use std::sync::{Arc, Mutex, OnceLock};

use adler::shell::{
    Ask, Feed, Frame, GridCursor, GridPicture, GridRow, GridUpdate, Image, ScreenEvent,
    ScreenUpdate, Update,
};
use gio::glib;
use rustix::event::{EventfdFlags, eventfd};
use rustix::io::{read, write};

/// What changed in a grid since it was last shown.
#[derive(Default)]
struct Grid {
    rows: u16,
    changed: BTreeMap<u16, GridRow>,
    cursor: Option<GridCursor>,
    pictures: Option<Vec<GridPicture>>,
}

#[derive(Default)]
struct Pending {
    asks: Vec<Ask>,
    updates: Vec<Update>,
    frames: Vec<Frame>,
    grids: BTreeMap<u32, Grid>,
    screens: Vec<ScreenUpdate>,
}

impl Pending {
    fn is_empty(&self) -> bool {
        self.updates.is_empty()
            && self.frames.is_empty()
            && self.grids.is_empty()
            && self.screens.is_empty()
            && self.asks.is_empty()
    }
}

struct Mailbox {
    parent: OnceLock<String>,
    restored: Option<serde_json::Value>,
    signal: OwnedFd,
    pending: Mutex<Pending>,
    screen_events: async_channel::Receiver<(u32, ScreenEvent)>,
}

#[derive(Clone)]
pub struct Sender(Arc<Mailbox>);

impl Sender {
    pub fn portal_parent(&self) -> &str {
        self.0.parent.get().map_or("", String::as_str)
    }

    pub fn restored(&self) -> Option<&serde_json::Value> {
        self.0.restored.as_ref()
    }

    pub fn present(&self, token: Option<String>) {
        self.queue(|pending| pending.asks.push(Ask::Present(token)));
    }

    pub fn send(&self, topic: &'static str, value: &(impl serde::Serialize + ?Sized)) {
        let json = serde_json::to_string(value).expect("a serializable interface update");
        self.queue(|pending| pending.updates.push(Update { topic, json }));
    }

    pub fn frame(&self, name: impl Into<Cow<'static, str>>, image: Option<Image>) {
        let name = name.into();
        self.queue(|pending| {
            if let Some(old) = pending.frames.iter_mut().find(|frame| frame.name == name) {
                old.image = image;
            } else {
                pending.frames.push(Frame { name, image });
            }
        });
    }

    pub fn grid(&self, update: GridUpdate) {
        self.queue(|pending| {
            let grid = pending.grids.entry(update.grid).or_default();
            grid.rows = update.rows;
            grid.cursor = update.cursor;
            grid.changed.extend(update.changed);
            if update.pictures.is_some() {
                grid.pictures = update.pictures;
            }
        });
    }

    pub fn screen(&self, update: ScreenUpdate) {
        self.queue(|pending| pending.screens.push(update));
    }

    /// What happens to the window's screens, by the number each one goes by.
    pub fn screen_events(&self) -> async_channel::Receiver<(u32, ScreenEvent)> {
        self.0.screen_events.clone()
    }

    fn queue(&self, add: impl FnOnce(&mut Pending)) {
        let mut pending = self.0.pending.lock().unwrap();
        let wake = pending.is_empty();
        add(&mut pending);
        if wake {
            write(&self.0.signal, &1_u64.to_ne_bytes()).expect("wake the interface");
        }
    }
}

pub struct Bridge {
    asks: Vec<Ask>,
    changes: Option<crate::session::Changes>,
    pub sender: Sender,
    frames: Vec<Frame>,
    grids: BTreeMap<u32, Grid>,
    screens: Vec<ScreenUpdate>,
    screen_events: async_channel::Sender<(u32, ScreenEvent)>,
    commands: async_channel::Sender<(String, String)>,
}

impl Bridge {
    pub fn new<Handler: FnMut(&str, &str) + 'static>(
        start: impl FnOnce(Sender) -> Handler + Send + 'static,
        session: Option<&crate::session::Session>,
        context: glib::MainContext,
    ) -> Result<Self, adler::shell::Error> {
        let (screen_events, seen) = async_channel::unbounded();
        let sender = Sender(Arc::new(Mailbox {
            parent: OnceLock::new(),
            restored: session.and_then(|s| s.restored.clone()),
            signal: eventfd(0, EventfdFlags::CLOEXEC)?,
            pending: Mutex::default(),
            screen_events: seen,
        }));
        let (commands, queue) = async_channel::unbounded::<(String, String)>();
        let out = sender.clone();
        std::thread::Builder::new()
            .name("app".into())
            .spawn(move || {
                context.block_on(async move {
                    let _appearance = crate::appearance::observe(out.clone());
                    let _palette = crate::palette::observe({
                        let out = out.clone();
                        move |colors| out.send("kontur.palette", colors)
                    })
                    .await;
                    let mut handle = start(out);
                    while let Ok((topic, json)) = queue.recv().await {
                        handle(&topic, &json);
                    }
                });
            })?;
        Ok(Self {
            asks: Vec::new(),
            changes: session.map(|s| s.changes.clone()),
            sender,
            commands,
            frames: Vec::new(),
            grids: BTreeMap::new(),
            screens: Vec::new(),
            screen_events,
        })
    }
}

impl Feed for Bridge {
    fn asks(&mut self) -> Vec<Ask> {
        std::mem::take(&mut self.asks)
    }

    fn portal_parent(&mut self, parent: &str) {
        self.sender
            .0
            .parent
            .set(parent.into())
            .expect("one parent per window");
    }

    fn fd(&self) -> Option<BorrowedFd<'_>> {
        Some(self.sender.0.signal.as_fd())
    }

    fn read(&mut self) -> Vec<Update> {
        let mailbox = &self.sender.0;
        let mut pending = mailbox.pending.lock().unwrap();
        if !pending.is_empty() {
            read(&mailbox.signal, &mut [0; 8]).expect("consume the wakeup");
        }
        std::mem::swap(&mut self.asks, &mut pending.asks);
        std::mem::swap(&mut self.frames, &mut pending.frames);
        std::mem::swap(&mut self.grids, &mut pending.grids);
        std::mem::swap(&mut self.screens, &mut pending.screens);
        std::mem::take(&mut pending.updates)
    }

    fn frames(&mut self) -> Vec<Frame> {
        std::mem::take(&mut self.frames)
    }

    fn grids(&mut self) -> Vec<GridUpdate> {
        std::mem::take(&mut self.grids)
            .into_iter()
            .map(
                |(
                    grid,
                    Grid {
                        rows,
                        changed,
                        cursor,
                        pictures,
                    },
                )| GridUpdate {
                    grid,
                    rows,
                    changed: changed.into_iter().collect(),
                    cursor,
                    pictures,
                },
            )
            .collect()
    }

    fn screens(&mut self) -> Vec<ScreenUpdate> {
        std::mem::take(&mut self.screens)
    }

    fn on_screen(&mut self, screen: u32, event: ScreenEvent) {
        let _ = self.screen_events.try_send((screen, event));
    }

    /// A topic that starts with `activate:` gets an activation token in its value, for opening
    /// another app.
    fn receive_with_activation(
        &mut self,
        topic: &str,
        json: &str,
        token: &mut dyn FnMut() -> Option<String>,
    ) -> bool {
        let Some(topic) = topic.strip_prefix("activate:") else {
            return self.receive(topic, json);
        };
        let mut value: serde_json::Value = serde_json::from_str(json).expect("the posted value");
        value["token"] = token().into();
        self.receive(topic, &value.to_string())
    }

    fn receive(&mut self, topic: &str, json: &str) -> bool {
        if topic == "window.keep" {
            if let Some(changes) = &self.changes {
                changes.keep(json);
            }
            return false;
        }
        self.commands.try_send((topic.into(), json.into())).is_ok()
    }
}
