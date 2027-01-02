use std::path::{Path, PathBuf};

use adler::edit::Document;
use adler::{App, FileDialog, State, command};

use super::super::recent;
use super::{Disk, Documents, encoding, write};

/// Saves a document, and asks where when it has no file yet or `elsewhere` is wanted. Gives whether
/// it was saved.
#[command]
pub async fn save_document(
    app: App,
    documents: State<Documents>,
    document: Document,
    elsewhere: bool,
    name: String,
    folder: Option<PathBuf>,
) -> Result<bool, String> {
    let known = documents
        .with(&document, |open| open.path.clone())
        .flatten();
    if let Some(path) = known.as_ref().filter(|_| !elsewhere) {
        documents.save(&document, path).await?;
        return Ok(true);
    }
    let beside = known.as_deref().and_then(Path::parent).map(Into::into);
    let dialog = FileDialog {
        name: Some(name),
        folder: beside.or(folder),
        ..FileDialog::default()
    };
    let chosen = app.choose_save_path(dialog).await;
    let Some(path) = chosen.map_err(|error| error.to_string())? else {
        return Ok(false);
    };
    documents.save(&document, &path).await?;
    let replaced = documents.at_besides(&path, &document);
    documents.remove(&replaced);
    documents.with(&document, |open| {
        if open.path.as_ref() != Some(&path) {
            open.path = Some(path.clone());
            open.number = 0;
            open.find_language();
        }
    });
    documents.show();
    documents.watch();
    documents.store(&app);
    recent::opened_file(&app, &path);
    Ok(true)
}

impl Documents {
    async fn save(&self, document: &Document, path: &Path) -> Result<(), String> {
        let cast = self.with(document, |open| {
            open.saving = true;
            open.cast()
        });
        let Some(cast) = cast else {
            return Ok(());
        };
        let (written, path) = (document.clone(), path.to_owned());
        let saved = adler::blocking(move || {
            let mut stamp = None;
            written.save(|text| {
                let bytes = encoding::encode(text, cast.format)?;
                let replaced = write::replace(&path, &bytes);
                stamp = Some(replaced.map_err(|error| error.to_string())?);
                Ok::<_, String>(())
            })?;
            Ok(stamp)
        })
        .await;
        self.change(document, |open| {
            open.saving = false;
            if let Ok(stamp) = &saved {
                open.stamp.clone_from(stamp);
                open.saved = cast;
                open.disk = Disk::Current;
            }
        });
        self.back_up(document);
        saved.map(drop)
    }

    /// What is open from the file that `saved` took the place of.
    fn at_besides(&self, path: &Path, saved: &Document) -> Vec<Document> {
        let open = self.open.borrow();
        open.iter()
            .filter(|open| open.path.as_deref() == Some(path))
            .map(|open| open.document.clone())
            .filter(|document| document.number() != saved.number())
            .collect()
    }
}
