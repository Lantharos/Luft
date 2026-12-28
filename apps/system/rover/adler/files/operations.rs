use std::cell::RefCell;
use std::fs;
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Component, Path, PathBuf};
use std::rc::Rc;
use std::time::{Duration, Instant};

use gio::prelude::*;
use gio::{Cancellable, File, FileCopyFlags, FileCreateFlags, FileQueryInfoFlags, FileType, glib};
use serde::Deserialize;

use crate::Sender;

#[path = "archive.rs"]
mod archive;
#[path = "history.rs"]
mod history;
#[path = "../../desktop/src/files/identity.rs"]
mod identity;
#[path = "../../desktop/src/files/transfer/seen.rs"]
mod seen;
#[path = "trash.rs"]
mod trash;

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
enum Command {
    Undo,
    Redo,
    RenameMany {
        entries: Vec<(String, String)>,
    },
    Folder {
        name: String,
    },
    File {
        name: String,
    },
    Rename {
        uri: String,
        name: String,
    },
    Transfer {
        uris: Vec<String>,
        cut: bool,
        destination: Option<String>,
    },
    Compress {
        uris: Vec<String>,
        name: String,
        zip: bool,
    },
    Extract {
        uris: Vec<String>,
    },
    Permissions {
        uri: String,
        identity: String,
        mode: u32,
    },
    Trash {
        uris: Vec<String>,
    },
    Restore {
        uris: Vec<String>,
    },
    Empty {
        uris: Vec<String>,
    },
}

#[derive(Debug)]
enum Failure {
    Message(&'static str),
    Io(glib::Error),
}

impl From<glib::Error> for Failure {
    fn from(error: glib::Error) -> Self {
        if error.matches(gio::IOErrorEnum::Exists) {
            Self::Message("rover-files-name-taken")
        } else {
            Self::Io(error)
        }
    }
}

impl From<std::io::Error> for Failure {
    fn from(error: std::io::Error) -> Self {
        if error.kind() == std::io::ErrorKind::AlreadyExists {
            return Self::Message("rover-files-name-taken");
        }
        Self::Io(glib::Error::new(
            gio::IOErrorEnum::Failed,
            &error.to_string(),
        ))
    }
}

type Result<T> = std::result::Result<T, Failure>;

fn child(folder: &File, name: &str) -> Result<File> {
    if name.is_empty()
        || name.contains(['/', '\0'])
        || !matches!(
            Path::new(name).components().next(),
            Some(Component::Normal(_))
        )
    {
        return Err(Failure::Message("rover-files-invalid-file-name"));
    }
    Ok(folder.child_for_display_name(name)?)
}

fn item(folder: &File, uri: &str) -> Result<File> {
    let file = File::for_uri(uri);
    if !file.has_parent(Some(folder)) {
        return Err(Failure::Message("rover-files-invalid-source"));
    }
    Ok(file)
}

fn local(file: &File) -> Result<PathBuf> {
    file.path()
        .ok_or(Failure::Message("rover-files-invalid-source"))
}

fn stage(folder: &Path) -> Result<tempfile::TempDir> {
    Ok(tempfile::Builder::new()
        .prefix(".rover-")
        .permissions(fs::Permissions::from_mode(0o700))
        .tempdir_in(folder)?)
}

fn publish(staged: &Path, target: &File) -> Result<()> {
    use rustix::fs::{CWD, RenameFlags, renameat_with};
    renameat_with(CWD, staged, CWD, local(target)?, RenameFlags::NOREPLACE)
        .map_err(std::io::Error::from)?;
    Ok(())
}

const COPY: FileCopyFlags = FileCopyFlags::NOFOLLOW_SYMLINKS;
const LINK: FileQueryInfoFlags = FileQueryInfoFlags::NOFOLLOW_SYMLINKS;

struct Job {
    record: history::Record,
    cancel: Cancellable,
    out: Sender,
    update: Instant,
}

impl Job {
    fn progress(&mut self, file: &File, done: i64, total: i64) {
        if self.update.elapsed() < Duration::from_millis(90) {
            return;
        }
        self.update = Instant::now();
        let name = file.basename().map(glib::filename_display_name);
        let fraction = if total > 0 {
            Some(done as f64 / total as f64)
        } else {
            None
        };
        self.out
            .send("operation.progress", &(name.as_deref(), fraction));
    }

    fn check(&self) -> Result<()> {
        self.cancel.set_error_if_cancelled()?;
        Ok(())
    }

    fn copy(
        &mut self,
        source: &File,
        target: &File,
        directory: bool,
        seen: &mut Option<seen::Seen>,
    ) -> Result<()> {
        self.check()?;
        let cancel = self.cancel.clone();
        if let Some(seen) = seen {
            let original = local(source)?;
            seen.add(&original, &fs::symlink_metadata(&original)?);
        }
        if !directory {
            source.copy(
                target,
                COPY,
                Some(&cancel),
                Some(&mut |done, total| self.progress(source, done, total)),
            )?;
            return Ok(());
        }
        let children =
            source.enumerate_children("standard::name,standard::type", LINK, Some(&cancel))?;
        target.make_directory(Some(&cancel))?;
        while let Some(info) = children.next_file(Some(&cancel))? {
            let file = source.child(info.name());
            self.copy(
                &file,
                &target.child(info.name()),
                info.file_type() == FileType::Directory,
                seen,
            )?;
        }
        if let Some((from, to)) = source.path().zip(target.path()) {
            std::fs::set_permissions(to, std::fs::metadata(from)?.permissions())?;
        }
        Ok(())
    }

    fn transfer(&mut self, source: &File, folder: &File, cut: bool) -> Result<File> {
        self.check()?;
        let cancel = self.cancel.clone();
        let basename = source
            .basename()
            .ok_or(Failure::Message("rover-files-invalid-source"))?;
        let directory = source.query_file_type(LINK, Some(&cancel)) == FileType::Directory;
        if directory {
            let inside = source.path().zip(folder.path()).is_some_and(|(from, to)| {
                identity::of_folder(&from).is_some_and(|id| identity::around(&to).contains(&id))
            });
            if inside || folder.equal(source) || folder.has_prefix(source) {
                return Err(Failure::Message("rover-operations-inside-itself"));
            }
        }
        if cut && source.has_parent(Some(folder)) {
            return Err(Failure::Message("rover-operations-already-here"));
        }
        let target = self.available(folder, &basename, directory)?;
        if let Some(to) = folder.path() {
            let from = source.path();
            if cut
                && let Some(original) = &from
                && fs::symlink_metadata(original)?.dev() == fs::metadata(&to)?.dev()
            {
                publish(original, &target)?;
                return Ok(target);
            }
            if !cut || from.is_some() {
                let scratch = stage(&to)?;
                let staged = scratch.path().join("data");
                let mut seen = cut.then(seen::Seen::default);
                self.copy(source, &File::for_path(&staged), directory, &mut seen)?;
                self.check()?;
                publish(&staged, &target)?;
                if let (Some(seen), Some(original)) = (seen, from) {
                    if !seen.is_all_of(&original) {
                        return Err(Failure::Message("rover-original-changed"));
                    }
                    trash::put(source, &self.cancel)?;
                }
                return Ok(target);
            }
        }
        if cut {
            source.move_(
                &target,
                COPY,
                Some(&cancel),
                Some(&mut |done, total| self.progress(source, done, total)),
            )?;
        } else {
            self.copy(source, &target, directory, &mut None)?;
        }
        Ok(target)
    }

    fn available(&self, folder: &File, basename: &Path, directory: bool) -> Result<File> {
        let mut target = folder.child(basename);
        let mut number = 1;
        while target.query_exists(Some(&self.cancel)) {
            self.check()?;
            number += 1;
            let mut name = basename.to_path_buf();
            let ext = (!directory)
                .then(|| name.extension().map(ToOwned::to_owned))
                .flatten();
            if ext.is_some() {
                name.set_extension("");
            }
            let mut next = name.into_os_string();
            next.push(format!(" ({number})"));
            if let Some(ext) = ext {
                next.push(".");
                next.push(ext);
            }
            target = folder.child(next);
        }
        Ok(target)
    }

    fn run(&mut self, folder: &File, command: Command) -> Result<Vec<String>> {
        let mut selected = Vec::new();
        match command {
            Command::Undo | Command::Redo => unreachable!(),
            Command::RenameMany { entries } => return history::rename(self, folder, entries),
            Command::Folder { name } => {
                let file = child(folder, &name)?;
                file.make_directory(Some(&self.cancel))?;
                self.record.created(&file);
                selected.push(file.uri().into());
            }
            Command::File { name } => {
                let file = child(folder, &name)?;
                file.create(FileCreateFlags::NONE, Some(&self.cancel))?
                    .close(Some(&self.cancel))?;
                self.record.created(&file);
                selected.push(file.uri().into());
            }
            Command::Rename { uri, name } => {
                let file = item(folder, &uri)?;
                let dest = child(folder, &name)?;
                if !dest.equal(&file) {
                    file.move_(
                        &dest,
                        COPY | FileCopyFlags::NO_FALLBACK_FOR_MOVE,
                        Some(&self.cancel),
                        None,
                    )?;
                }
                self.record.moved(&dest, &file);
                selected.push(dest.uri().into());
            }
            Command::Transfer {
                uris,
                destination,
                cut,
            } => {
                let dest = destination
                    .map(|uri| item(folder, &uri))
                    .transpose()?
                    .unwrap_or_else(|| folder.clone());
                for uri in uris {
                    let original = File::for_uri(&uri);
                    let result = self.transfer(&original, &dest, cut)?;
                    if cut {
                        self.record.moved(&result, &original);
                    } else {
                        self.record.created(&result);
                    }
                    if dest.equal(folder) {
                        selected.push(result.uri().into());
                    }
                }
            }
            Command::Permissions {
                uri,
                identity,
                mode,
            } => {
                let target = item(folder, &uri)?;
                let (id, previous) = super::inspect::permissions(&target, &identity, mode)?;
                self.record.mode(target, id, previous);
                selected.push(uri);
            }
            Command::Compress { uris, name, zip } => {
                let archive = archive::compress(self, folder, &uris, &name, zip)?;
                self.record.created(&archive);
                selected.push(archive.uri().into());
            }
            Command::Extract { uris } => {
                for uri in uris {
                    let result = archive::extract(self, folder, &uri)?;
                    self.record.created(&result);
                    selected.push(result.uri().into());
                }
            }
            Command::Trash { uris } => {
                for uri in uris {
                    let file = item(folder, &uri)?;
                    self.progress(&file, 0, 0);
                    self.check()?;
                    let target = trash::put(&file, &self.cancel)?;
                    self.record.trashed(&file, target);
                }
            }
            Command::Restore { uris } => {
                for uri in uris {
                    let file = item(folder, &uri)?;
                    self.progress(&file, 0, 0);
                    let path = trash::restore(&file, None, &self.cancel)?;
                    self.record.created(&File::for_path(path));
                }
            }
            Command::Empty { uris } => {
                for uri in uris {
                    let file = item(folder, &uri)?;
                    if !folder.equal(&File::for_uri("trash:///")) {
                        return Err(Failure::Message("rover-files-invalid-source"));
                    }
                    self.progress(&file, 0, 0);
                    file.delete(Some(&self.cancel))?;
                }
            }
        }
        Ok(selected)
    }
}

pub(super) fn worker(out: Sender) -> impl FnMut(&str, &str, &File) -> bool {
    let history = Rc::new(RefCell::new(history::History::default()));
    let active = Rc::new(RefCell::new(None::<Cancellable>));
    move |topic, json, folder| {
        if topic == "operation.cancel" {
            if let Some(cancel) = &*active.borrow() {
                cancel.cancel();
            }
            return true;
        }
        if topic != "operation" {
            return false;
        }
        if active.borrow().is_some() {
            return true;
        }
        let out = out.clone();
        let active = active.clone();
        let history = history.clone();
        let cancel = Cancellable::new();
        out.send("operation.progress", &(None::<String>, None::<f64>));
        active.replace(Some(cancel.clone()));
        let target = folder.clone();
        let command = serde_json::from_str(json);
        glib::MainContext::ref_thread_default().spawn_local(async move {
            let job_cancel = cancel.clone();
            let mut job = Job {
                record: history::Record::default(),
                cancel,
                out: out.clone(),
                update: Instant::now(),
            };
            let mut stacks = history.take();
            let (stacks, result) = gio::spawn_blocking(move || {
                let result = command
                    .map_err(|_| Failure::Message("rover-files-invalid-source"))
                    .and_then(|cmd| stacks.run(&mut job, &target, cmd));
                (stacks, result)
            })
            .await
            .expect("file operation worker");
            out.send("operation.history", &stacks.state());
            history.replace(stacks);
            active.take();
            let (items, error) = match result {
                Ok(items) => (items, None),
                Err(Failure::Message(id)) => (Vec::new(), Some(id.to_string())),
                Err(Failure::Io(error))
                    if job_cancel.is_cancelled() || error.matches(gio::IOErrorEnum::Cancelled) =>
                {
                    (Vec::new(), None)
                }
                Err(Failure::Io(error)) => (Vec::new(), Some(error.message().to_owned())),
            };
            out.send("operation.done", &(items, error));
        });
        true
    }
}
