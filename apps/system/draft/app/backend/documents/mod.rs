//! The documents that are open, each with the file it came from.

pub mod backups;
pub mod disk;
pub mod earlier;
pub mod encoding;
pub mod opening;
pub mod saving;
pub mod session;
mod write;

use std::cell::{OnceCell, RefCell};
use std::path::{Path, PathBuf};

use adler::edit::{Document, Indent, Manners};
use adler::{App, State, Topic, command};
use luft_i18n::t;

use super::code::languages::{self, Language};
use super::code::{Code, Plain};
use super::settings::SETTINGS;
use super::words::WORDS;
use backups::Backup;
use disk::Watched;
use encoding::Format;
use session::Layout;
use write::Stamp;

pub static FILES: Topic<Vec<File>> = Topic::new("files").from_setup();

/// Longer documents stay plain.
const COLOURED: usize = 10 * 1024 * 1024;

/// How a document compares to its file.
#[adler::data]
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Disk {
    Current,
    /// Something else wrote to the file while the document had changes of its own.
    Changed,
    Gone,
}

/// What there is to show about a document besides its text.
#[adler::data]
pub struct File {
    document: Document,
    path: Option<PathBuf>,
    /// Which one without a name it is, counted from one.
    number: u32,
    /// The name of its syntax, and what people call that.
    language: Option<String>,
    title: Option<String>,
    prose: bool,
    markdown: bool,
    spaces: bool,
    width: u8,
    encoding: String,
    returns: bool,
    /// Whether it would be written in another way than its file is.
    recast: bool,
    disk: Disk,
}

/// How a file is written, apart from its text.
#[derive(Clone, Copy, PartialEq, Eq)]
struct Cast {
    format: Format,
    returns: bool,
}

struct Open {
    document: Document,
    path: Option<PathBuf>,
    number: u32,
    language: Language,
    format: Format,
    /// How its file is written.
    saved: Cast,
    stamp: Option<Stamp>,
    disk: Disk,
    saving: bool,
    backup: Backup,
}

impl Open {
    fn cast(&self) -> Cast {
        Cast {
            format: self.format,
            returns: self.document.ends_with_returns(),
        }
    }

    fn is_changed(&self) -> bool {
        self.document.is_changed() || self.cast() != self.saved
    }

    fn show(&self) -> File {
        let manners = self.document.manners();
        File {
            document: self.document.clone(),
            path: self.path.clone(),
            number: self.number,
            language: self.language.map(|language| language.name.clone()),
            title: self.language.map(languages::title),
            prose: languages::is_prose(self.language, self.path.as_deref()),
            markdown: self
                .language
                .is_some_and(|language| language.name == languages::MARKDOWN),
            spaces: matches!(manners.indent, Some(Indent::Spaces(_))),
            width: manners.tab_width,
            encoding: self.format.name(),
            returns: self.document.ends_with_returns(),
            recast: self.cast() != self.saved,
            disk: self.disk,
        }
    }

    fn speak(&mut self, language: Language) {
        self.language = language;
        self.document.set_manners(Manners {
            close_brackets: language.is_some_and(|language| language.name != languages::MARKDOWN),
            comment: language.and_then(languages::comment),
            ..self.document.manners()
        });
        match language {
            Some(language) => self.document.highlight_with(Code::new(language)),
            None => self.document.highlight_with(Plain),
        }
    }

    /// Takes the language its name or its first line says.
    fn find_language(&mut self) {
        let text = self.document.snapshot();
        let found = self.path.as_deref().filter(|_| text.len() <= COLOURED);
        self.speak(found.and_then(|path| languages::of_file(path, &text.line(0))));
    }
}

pub struct Documents {
    app: App,
    open: RefCell<Vec<Open>>,
    layout: RefCell<Layout>,
    watched: Watched,
    /// Whether the window was opened for files alone, once it has begun.
    alone: OnceCell<bool>,
}

impl Documents {
    pub fn new(app: &App) -> adler::Result<Self> {
        Ok(Self {
            app: app.clone(),
            open: RefCell::default(),
            layout: RefCell::default(),
            watched: Watched::new(app)?,
            alone: OnceCell::new(),
        })
    }

    /// Does something with a document, unless it was closed in the meantime.
    fn with<T>(&self, document: &Document, work: impl FnOnce(&mut Open) -> T) -> Option<T> {
        let mut open = self.open.borrow_mut();
        open.iter_mut()
            .find(|open| open.document.number() == document.number())
            .map(work)
    }

    fn at(&self, path: &Path) -> Option<Document> {
        let open = self.open.borrow();
        let known = open
            .iter()
            .find(|open| open.path.as_deref() == Some(path))?;
        Some(known.document.clone())
    }

    /// Shows what the documents are like now.
    fn show(&self) {
        let files: Vec<File> = self.open.borrow().iter().map(Open::show).collect();
        self.app.send(&FILES, &files);
    }

    /// Changes a document in a way that the interface shows.
    fn change(&self, document: &Document, change: impl FnOnce(&mut Open)) {
        self.with(document, change);
        self.show();
    }

    fn remove(&self, documents: &[Document]) {
        let gone: Vec<Open> = self
            .open
            .borrow_mut()
            .extract_if(.., |open| {
                documents
                    .iter()
                    .any(|gone| gone.number() == open.document.number())
            })
            .collect();
        for open in gone {
            open.backup.forget(&self.app);
        }
        self.show();
        self.watch();
    }
}

#[command]
pub fn new_document(documents: State<Documents>) -> Document {
    documents.create()
}

/// Closes documents with whatever wasn’t saved.
#[command]
pub fn close_documents(documents: State<Documents>, closed: Vec<Document>) {
    documents.remove(&closed);
}

#[command]
pub fn set_language(documents: State<Documents>, document: Document, language: Option<String>) {
    documents.change(&document, |open| {
        open.speak(language.as_deref().and_then(languages::named));
    });
}

#[command]
pub fn set_indent(documents: State<Documents>, document: Document, spaces: bool, width: u8) {
    documents.change(&document, |open| {
        open.document.set_manners(Manners {
            tab_width: width,
            indent: Some(if spaces {
                Indent::Spaces(width)
            } else {
                Indent::Tabs
            }),
            ..open.document.manners()
        });
    });
}

/// Goes by what the text is indented with already.
#[command]
pub fn find_indent(documents: State<Documents>, app: App, document: Document) {
    let found = app.saved(&SETTINGS).manners(&document);
    documents.change(&document, |open| {
        open.document.set_manners(Manners {
            tab_width: found.tab_width,
            indent: found.indent,
            ..open.document.manners()
        });
    });
}

/// Changes how lines end when the document is saved.
#[command]
pub fn set_returns(documents: State<Documents>, document: Document, returns: bool) {
    documents.change(&document, |open| open.document.end_with_returns(returns));
    documents.back_up(&document);
}

/// Changes what the document is saved in.
#[command]
pub fn set_encoding(
    documents: State<Documents>,
    document: Document,
    encoding: String,
) -> Result<(), String> {
    let format = known_format(&encoding)?;
    documents.change(&document, |open| open.format = format);
    documents.back_up(&document);
    Ok(())
}

fn known_format(name: &str) -> Result<Format, String> {
    Format::named(name).ok_or_else(|| t!(WORDS, "draft-error-unknown-encoding", encoding = name))
}
