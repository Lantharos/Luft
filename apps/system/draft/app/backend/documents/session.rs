//! What was open, for the next time.

use std::path::PathBuf;

use adler::edit::{Caret, Document};
use adler::{App, Saved, State, command};

use super::super::code::languages;
use super::backups::{self, Backup};
use super::opening::{self, Opened};
use super::write::Stamp;
use super::{Disk, Documents, Open};

/// What a window with a folder had open, and what one that was opened for files alone did.
#[adler::data]
#[derive(Clone, Default)]
pub struct Sessions {
    pub(super) whole: Session,
    pub(super) files: Session,
}

pub static SESSIONS: Saved<Sessions> = Saved::new("session");

#[adler::data]
#[derive(Clone, Default)]
pub struct Session {
    pub(super) folder: Option<PathBuf>,
    pub(super) expanded: Vec<PathBuf>,
    pub(super) tabs: Vec<Kept>,
    /// The name of the copy of the document that was in front.
    pub(super) current: Option<String>,
}

#[adler::data]
#[derive(Clone, Default)]
pub struct Kept {
    /// What its copy is called.
    pub(super) name: String,
    pub(super) path: Option<PathBuf>,
    /// Whether it had changes that weren’t saved.
    pub(super) changed: bool,
    /// How its file was when it was read last.
    pub(super) stamp: Option<Stamp>,
    pub(super) language: Option<String>,
    pub(super) encoding: String,
    pub(super) anchor: u32,
    pub(super) caret: u32,
    /// The first line in sight.
    pub(super) line: u32,
}

/// What the window shows, in the order of its tabs.
#[adler::data]
#[derive(Clone, Default)]
pub struct Layout {
    pub documents: Vec<Document>,
    pub current: Option<Document>,
    pub folder: Option<PathBuf>,
    /// The folders in it whose files are in sight.
    pub expanded: Vec<PathBuf>,
}

/// What the window starts with.
#[adler::data]
pub struct Beginning {
    layout: Layout,
    problem: Option<String>,
    home: Option<PathBuf>,
}

/// Opens what was open the last time, and what Draft was opened with now. An interface that starts
/// over gets what is open already.
#[command]
pub async fn begin(app: App, documents: State<Documents>) -> Beginning {
    let launch = app.launch().files;
    let alone = !launch.is_empty() && !launch.iter().any(|path| path.is_dir());
    if documents.alone.set(alone).is_err() {
        return Beginning {
            layout: documents.layout.borrow().clone(),
            problem: None,
            home: std::env::home_dir(),
        };
    }
    let sessions = app.saved(&SESSIONS);
    let known = [&sessions.whole, &sessions.files];
    let names = known.iter().flat_map(|session| &session.tabs);
    backups::clean(&app, names.map(|tab| tab.name.clone()).collect()).await;

    let Sessions {
        mut whole,
        mut files,
    } = sessions;
    files.tabs.retain(|tab| tab.changed);
    let session = if alone {
        Session {
            tabs: files.tabs,
            ..Session::default()
        }
    } else {
        let known = |tab: &Kept| files.tabs.iter().any(|other| other.path == tab.path);
        whole.tabs.retain(|tab| tab.changed || !known(tab));
        whole.tabs.append(&mut files.tabs);
        app.change(&SESSIONS, |sessions| sessions.files = files);
        whole
    };
    let restoring: Vec<_> = session
        .tabs
        .into_iter()
        .map(|kept| {
            let documents = documents.clone();
            adler::spawn(async move { documents.restore(kept).await })
        })
        .collect();
    let mut layout = Layout::default();
    for restored in restoring {
        let Ok(Some(open)) = restored.await else {
            continue;
        };
        let current = Some(&open.backup.name) == session.current.as_ref();
        let document = documents.add(open);
        if current {
            layout.current = Some(document.clone());
        }
        layout.documents.push(document);
    }

    let Opened {
        documents: opened,
        folder,
        problem,
    } = documents.open_all(launch).await;
    layout.current = opened.last().cloned().or(layout.current);
    for document in opened {
        if !layout
            .documents
            .iter()
            .any(|known| known.number() == document.number())
        {
            layout.documents.push(document);
        }
    }
    let kept = session.folder.filter(|folder| folder.is_dir());
    if folder.is_none() || folder == kept {
        layout.expanded = session.expanded;
    }
    layout.folder = folder.or(kept);
    Beginning {
        layout,
        problem,
        home: std::env::home_dir(),
    }
}

/// Keeps what the window shows, for the next time.
#[command]
pub fn remember(app: App, documents: State<Documents>, layout: Layout) {
    documents.layout.replace(layout);
    documents.watch();
    documents.store(&app);
}

impl Documents {
    pub(super) fn store(&self, app: &App) {
        let layout = self.layout.borrow();
        let keep = |document: &Document| self.with(document, |open| Kept::new(open));
        let session = Session {
            folder: layout.folder.clone(),
            expanded: layout.expanded.clone(),
            tabs: layout.documents.iter().filter_map(keep).collect(),
            current: layout.current.as_ref().and_then(keep).map(|kept| kept.name),
        };
        app.change(&SESSIONS, |sessions| {
            if self.alone.get() == Some(&true) {
                sessions.files = session;
            } else {
                sessions.whole = session;
            }
        });
    }

    async fn restore(&self, kept: Kept) -> Option<Open> {
        let backup = Backup::named(kept.name.clone());
        let file = match &kept.path {
            Some(path) => opening::read(path, None).await.ok(),
            None => None,
        };
        let text = match kept.changed {
            true => backups::read(&self.app, &kept.name).await,
            false => None,
        };
        let mut open = match (&kept.path, file) {
            (Some(path), Some(contents)) => {
                let moved = kept.stamp.as_ref() != Some(&contents.stamp);
                let mut open = self.found(path, contents, backup);
                if text.is_some() && moved {
                    open.disk = Disk::Changed;
                }
                open
            }
            (path, _) => {
                text.as_ref()?;
                let mut open = self.blank(backup);
                if path.is_some() {
                    open.path.clone_from(path);
                    open.number = 0;
                    open.disk = Disk::Gone;
                }
                open
            }
        };
        let document = &open.document;
        if let Some(text) = text {
            document.set_text(&text);
            document.end_with_returns(Document::new(&text).ends_with_returns());
            if let Some(format) = super::Format::named(&kept.encoding) {
                open.format = format;
            }
        }
        let length = document.snapshot().len();
        document.set_carets([Caret::new(
            length.min(kept.anchor as usize),
            length.min(kept.caret as usize),
        )]);
        document.show_from(kept.line as usize);
        match kept.language.as_deref().and_then(languages::named) {
            Some(language) => open.speak(Some(language)),
            None => open.find_language(),
        }
        Some(open)
    }
}

impl Kept {
    fn new(open: &Open) -> Self {
        let document = &open.document;
        let Caret { anchor, head, .. } = document.main_caret();
        Self {
            name: open.backup.name.clone(),
            path: open.path.clone(),
            changed: open.is_changed(),
            stamp: open.stamp.clone(),
            language: open.language.map(|language| language.name.clone()),
            encoding: open.format.name(),
            anchor: anchor as u32,
            caret: head as u32,
            line: document.first_line() as u32,
        }
    }
}
