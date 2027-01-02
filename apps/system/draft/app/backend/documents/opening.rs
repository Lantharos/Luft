use std::io;
use std::path::{Path, PathBuf};

use adler::edit::Document;
use adler::{App, State, command};
use luft_i18n::t;

use super::super::recent;
use super::super::settings::SETTINGS;
use super::super::words::WORDS;
use super::backups::Backup;
use super::encoding::{self, Format, USUAL};
use super::write::Stamp;
use super::{Cast, Disk, Documents, Open, known_format};

/// A file as it was read.
pub struct Contents {
    pub text: String,
    pub format: Format,
    pub stamp: Stamp,
}

pub async fn read(path: &Path, wanted: Option<Format>) -> Result<Contents, String> {
    let file = path.to_owned();
    let (bytes, stamp) = adler::blocking(move || {
        let stamp = Stamp::of(&file)?;
        io::Result::Ok((std::fs::read(&file)?, stamp))
    })
    .await
    .map_err(|_| t!(WORDS, "draft-error-read", path = path.display().to_string()))?;
    let (text, format) = adler::blocking(move || encoding::decode(&bytes, wanted)).await?;
    Ok(Contents {
        text,
        format,
        stamp,
    })
}

/// What came of opening files and folders.
#[adler::data]
#[derive(Default)]
pub struct Opened {
    pub documents: Vec<Document>,
    pub folder: Option<PathBuf>,
    /// Why one of them couldn’t be opened.
    pub problem: Option<String>,
}

#[command]
pub async fn open_paths(documents: State<Documents>, paths: Vec<PathBuf>) -> Opened {
    documents.open_all(paths).await
}

/// Lets the person choose files to open.
#[command]
pub async fn choose_files(
    app: App,
    documents: State<Documents>,
    folder: Option<PathBuf>,
) -> adler::Result<Opened> {
    let dialog = adler::FileDialog {
        folder,
        ..Default::default()
    };
    let chosen = app.choose_files(dialog).await?;
    Ok(documents.open_all(chosen.unwrap_or_default()).await)
}

/// Starts over from the file, in another encoding if one is given.
#[command]
pub async fn reload(
    documents: State<Documents>,
    document: Document,
    encoding: Option<String>,
) -> Result<(), String> {
    let wanted = encoding.as_deref().map(known_format).transpose()?;
    documents.reload(&document, wanted).await
}

impl Documents {
    pub(super) async fn open_all(&self, paths: Vec<PathBuf>) -> Opened {
        let mut opened = Opened::default();
        for path in paths {
            if path.is_dir() {
                recent::opened_folder(&self.app, &path);
                opened.folder = Some(path);
                continue;
            }
            match self.open(&path).await {
                Ok(document) => {
                    recent::opened_file(&self.app, &path);
                    opened.documents.push(document);
                }
                Err(problem) => opened.problem = Some(problem),
            }
        }
        opened
    }

    async fn open(&self, path: &Path) -> Result<Document, String> {
        if let Some(known) = self.at(path) {
            return Ok(known);
        }
        let contents = read(path, None).await?;
        if let Some(known) = self.at(path) {
            return Ok(known);
        }
        let mut open = self.found(path, contents, Backup::new());
        open.find_language();
        Ok(self.add(open))
    }

    /// A document with what was read from its file.
    pub(super) fn found(&self, path: &Path, contents: Contents, backup: Backup) -> Open {
        let document = Document::new(&contents.text);
        document.set_manners(self.app.saved(&SETTINGS).manners(&document));
        Open {
            path: Some(path.to_owned()),
            number: 0,
            language: None,
            format: contents.format,
            saved: Cast {
                format: contents.format,
                returns: document.ends_with_returns(),
            },
            stamp: Some(contents.stamp),
            disk: Disk::Current,
            saving: false,
            document,
            backup,
        }
    }

    /// A document that isn’t a file yet.
    pub(super) fn blank(&self, backup: Backup) -> Open {
        let document = Document::new("");
        document.set_manners(self.app.saved(&SETTINGS).manners(&document));
        let open = self.open.borrow();
        let number = (1..)
            .find(|number| !open.iter().any(|open| open.number == *number))
            .expect("there is always another number");
        Open {
            path: None,
            number,
            language: None,
            format: USUAL,
            saved: Cast {
                format: USUAL,
                returns: false,
            },
            stamp: None,
            disk: Disk::Current,
            saving: false,
            document,
            backup,
        }
    }

    pub(super) fn create(&self) -> Document {
        self.add(self.blank(Backup::new()))
    }

    pub(super) fn add(&self, mut open: Open) -> Document {
        let document = open.document.clone();
        open.backup.follow(&self.app, &document);
        self.open.borrow_mut().push(open);
        self.show();
        self.watch();
        document
    }

    pub(super) async fn reload(
        &self,
        document: &Document,
        wanted: Option<Format>,
    ) -> Result<(), String> {
        let Some(path) = self.with(document, |open| open.path.clone()).flatten() else {
            return Ok(());
        };
        let Contents {
            text,
            format,
            stamp,
        } = read(&path, wanted).await?;
        document.set_text(&text);
        document.end_with_returns(Document::new(&text).ends_with_returns());
        document.mark_saved();
        self.change(document, |open| {
            open.format = format;
            open.saved = open.cast();
            open.stamp = Some(stamp);
            open.disk = Disk::Current;
        });
        self.back_up(document);
        Ok(())
    }
}
