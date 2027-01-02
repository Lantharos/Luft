//! Copies of what wasn’t saved yet, which are there when Draft opens again.

use std::collections::BTreeSet;
use std::fs::{self, DirBuilder};
use std::io;
use std::os::unix::fs::DirBuilderExt;
use std::path::PathBuf;
use std::rc::Rc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use adler::edit::Document;
use adler::{App, State, command};
use tokio::sync::Mutex;
use tokio::task::JoinHandle;
use tokio::time::timeout;

use super::{Documents, write};

/// How long nothing is typed before a copy is made.
const QUIET: Duration = Duration::from_millis(1200);
/// Longer texts aren’t copied.
const LONGEST: usize = 32 * 1024 * 1024;

pub struct Backup {
    /// The name of the copy, if there is to be one.
    pub name: String,
    /// The revision of the document that was copied, while only one copy is made at a time.
    made: Rc<Mutex<Option<u64>>>,
    follower: Option<JoinHandle<()>>,
}

impl Backup {
    pub fn new() -> Self {
        let now = SystemTime::now().duration_since(UNIX_EPOCH);
        Self::named(format!("{:x}", now.unwrap_or_default().as_nanos()))
    }

    pub fn named(name: String) -> Self {
        Self {
            name,
            made: Rc::default(),
            follower: None,
        }
    }

    /// Copies the document whenever someone stops writing in it for a moment.
    pub fn follow(&mut self, app: &App, document: &Document) {
        let documents = app.state::<Documents>();
        let document = document.clone();
        let mut changes = document.watch();
        let mut seen = document.state().revision;
        self.follower = Some(adler::spawn(async move {
            while changes.changed().await.is_ok() {
                while let Ok(Ok(())) = timeout(QUIET, changes.changed()).await {}
                let now = document.state().revision;
                if now != seen {
                    seen = now;
                    documents.keep(&document).await;
                }
            }
        }));
    }

    pub fn forget(self, app: &App) {
        if let Some(follower) = self.follower {
            follower.abort();
        }
        let app = app.clone();
        adler::spawn(async move {
            let _last = self.made.lock().await;
            remove(&app, &self.name).await;
        });
    }
}

pub(super) fn path(app: &App, name: &str) -> io::Result<PathBuf> {
    let folder = app.data_folder()?.join("unsaved");
    DirBuilder::new()
        .recursive(true)
        .mode(0o700)
        .create(&folder)?;
    Ok(folder.join(name))
}

pub async fn read(app: &App, name: &str) -> Option<String> {
    let path = path(app, name).ok()?;
    adler::blocking(move || fs::read_to_string(path)).await.ok()
}

async fn remove(app: &App, name: &str) {
    if let Ok(path) = path(app, name) {
        let _ = adler::blocking(move || fs::remove_file(path)).await;
    }
}

/// Throws away copies that nothing knows of any more.
pub async fn clean(app: &App, known: BTreeSet<String>) {
    let Ok(folder) = path(app, "") else {
        return;
    };
    adler::blocking(move || {
        for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
            if !known.contains(&*entry.file_name().to_string_lossy()) {
                let _ = fs::remove_file(entry.path());
            }
        }
    })
    .await;
}

/// Makes sure that everything is there when Draft opens again. Gives the documents whose changes
/// would be lost.
#[command]
pub async fn finish(app: App, documents: State<Documents>) -> Vec<Document> {
    let open: Vec<Document> = {
        let open = documents.open.borrow();
        open.iter().map(|open| open.document.clone()).collect()
    };
    let mut lost = Vec::new();
    for document in open {
        if !documents.keep(&document).await {
            lost.push(document);
        }
    }
    documents.store(&app);
    lost
}

impl Documents {
    /// Brings the copy of a document up to date in its own time.
    pub(super) fn back_up(&self, document: &Document) {
        let documents = self.app.state::<Self>();
        let document = document.clone();
        adler::spawn(async move { documents.keep(&document).await });
    }

    /// Copies what wasn’t saved, or takes the copy away when everything was. Gives whether nothing
    /// can be lost now.
    async fn keep(&self, document: &Document) -> bool {
        let backup = self.with(document, |open| {
            (open.backup.name.clone(), open.backup.made.clone())
        });
        let Some((name, made)) = backup else {
            return true;
        };
        let mut made = made.lock().await;
        let revision = document.state().revision;
        let changed = self
            .with(document, |open| open.is_changed())
            .unwrap_or(false);
        let wanted = changed.then_some(revision);
        if *made != wanted {
            if changed {
                if !self.copy(document, &name).await {
                    return false;
                }
            } else {
                remove(&self.app, &name).await;
            }
            *made = wanted;
        }
        drop(made);
        self.store(&self.app);
        true
    }

    async fn copy(&self, document: &Document, name: &str) -> bool {
        if document.snapshot().len() > LONGEST {
            return false;
        }
        let Ok(path) = path(&self.app, name) else {
            return false;
        };
        let document = document.clone();
        adler::blocking(move || write::replace(&path, document.text().as_bytes()))
            .await
            .is_ok()
    }
}
