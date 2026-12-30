use std::cell::RefCell;
use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Component, Path, PathBuf};
use std::rc::Rc;
use std::time::{Duration, Instant};

use gio::prelude::*;
use gio::{Cancellable, File, FileCopyFlags, FileCreateFlags, FileQueryInfoFlags, glib};
use serde::Deserialize;

use crate::Sender;
use rover_lib::transfers::{Activity, Control, OperationType, Resolution, Transfer};

#[path = "archive.rs"]
mod archive;
#[path = "history.rs"]
mod history;
#[path = "../../desktop/src/files/identity.rs"]
mod identity;
#[path = "../../desktop/src/files/transfer/seen.rs"]
mod seen;
#[path = "transfer.rs"]
mod transfer;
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
        #[serde(default)]
        dropped: bool,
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
    Transfer(String),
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

fn renamed(folder: &File, source: &File, name: &str) -> Result<File> {
    let target = child(folder, name)?;
    if let Some(path) = source.path() {
        let renamed = rover_lib::vaults::keep_hidden_suffix(&path, name);
        return Ok(folder.child(renamed));
    }
    Ok(target)
}

/// Something in the open folder, or found by a search below it.
fn item(folder: &File, uri: &str) -> Result<File> {
    let file = File::for_uri(uri);
    if !file.has_prefix(folder) {
        return Err(Failure::Message("rover-files-invalid-source"));
    }
    check_folder(&parent(&file)?)?;
    Ok(file)
}

fn parent(file: &File) -> Result<File> {
    file.parent()
        .ok_or(Failure::Message("rover-files-invalid-source"))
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
    engine: Option<Transfer>,
    activity: Option<Activity>,
    index: usize,
    grouped: bool,
}

impl Job {
    fn progress(&mut self, file: &File, done: i64, total: i64) {
        if self.update.elapsed() < Duration::from_millis(90) {
            return;
        }
        self.update = Instant::now();
        let name = file.basename().map(glib::filename_display_name);
        if let Some(activity) = &self.activity {
            activity.progress(
                name.as_deref().unwrap_or_default().to_owned(),
                done.max(0) as u64,
                total.max(0) as u64,
                self.index,
            );
            return;
        }
        let fraction = if total > 0 {
            Some(done as f64 / total as f64)
        } else {
            None
        };
        self.out
            .send("operation.progress", &(name.as_deref(), fraction));
    }

    fn begin(&mut self, kind: OperationType, count: usize) {
        self.activity = Some(
            self.engine
                .as_ref()
                .expect("staged operation")
                .begin(kind, count),
        );
    }

    fn check(&self) -> Result<()> {
        if let Some(activity) = &self.activity {
            activity.check().map_err(Failure::Transfer)?;
        }
        self.cancel.set_error_if_cancelled()?;
        Ok(())
    }

    fn available(&self, folder: &File, basename: &Path, directory: bool) -> Result<File> {
        let mut target = folder.child(basename);
        let mut name = basename.to_path_buf();
        let suffix = if !directory || name.extension().is_some_and(|ext| ext == "vault") {
            name.extension().map(ToOwned::to_owned)
        } else {
            None
        };
        if suffix.is_some() {
            name.set_extension("");
        }
        let mut number = 1;
        loop {
            self.check()?;
            match target.query_info("standard::type", LINK, Some(&self.cancel)) {
                Err(error) if error.matches(gio::IOErrorEnum::NotFound) => return Ok(target),
                Err(error) => return Err(error.into()),
                Ok(_) => {}
            }
            number += 1;
            let mut next = name.clone().into_os_string();
            next.push(format!(" ({number})"));
            if let Some(ext) = &suffix {
                next.push(".");
                next.push(ext);
            }
            target = folder.child(next);
        }
    }

    fn run(&mut self, folder: &File, command: Command) -> Result<Vec<String>> {
        let mut selected = Vec::new();
        match command {
            Command::Undo | Command::Redo => unreachable!(),
            Command::RenameMany { entries } => return history::rename(self, folder, entries),
            Command::Folder { name } => {
                let file = child(folder, &name)?;
                if let Some(path) = file.path().filter(|_| file.is_native()) {
                    rover_lib::create_empty_folder(&path).map_err(Failure::Transfer)?;
                } else {
                    file.make_directory(Some(&self.cancel))?;
                }
                self.record.created(&file);
                selected.push(file.uri().into());
            }
            Command::File { name } => {
                let file = child(folder, &name)?;
                if let Some(path) = file.path().filter(|_| file.is_native()) {
                    rover_lib::create_empty_file(&path).map_err(Failure::Transfer)?;
                } else {
                    file.create(FileCreateFlags::NONE, Some(&self.cancel))?
                        .close(Some(&self.cancel))?;
                }
                self.record.created(&file);
                selected.push(file.uri().into());
            }
            Command::Rename { uri, name } => {
                let file = item(folder, &uri)?;
                let dest = renamed(&parent(&file)?, &file, &name)?;
                if dest.equal(&file) {
                    return Ok(vec![uri]);
                }
                if file.is_native() {
                    rover_lib::rename_entry(&local(&file)?, &local(&dest)?)
                        .map_err(Failure::Transfer)?;
                } else {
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
                    .map(|uri| File::for_uri(&uri))
                    .unwrap_or_else(|| folder.clone());
                return self.transfer(uris, &dest, cut);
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
                self.begin(OperationType::Compress, uris.len());
                let archive = archive::compress(self, folder, &uris, &name, zip)?;
                self.record.created(&archive);
                selected.push(archive.uri().into());
            }
            Command::Extract { uris } => {
                self.begin(OperationType::Extract, uris.len());
                for (index, uri) in uris.iter().enumerate() {
                    self.index = index;
                    let result = archive::extract(self, folder, uri, index + 1 == uris.len())?;
                    self.record.created(&result);
                    selected.push(result.uri().into());
                }
            }
            Command::Trash { uris, dropped } => {
                let mut denied = Vec::new();
                for uri in uris {
                    let file = if dropped {
                        let file = File::for_uri(&uri);
                        if file.has_uri_scheme("trash") {
                            return Err(Failure::Message("rover-files-invalid-source"));
                        }
                        check_folder(&parent(&file)?)?;
                        file
                    } else {
                        item(folder, &uri)?
                    };
                    self.progress(&file, 0, 0);
                    self.check()?;
                    if file.is_native() {
                        let target = rover_lib::put_or_defer(&local(&file)?, &mut denied)
                            .map_err(Failure::Transfer)?;
                        self.record.trashed(target);
                    } else {
                        file.trash(Some(&self.cancel))?;
                    }
                }
                self.check()?;
                for trashed in rover_lib::put_denied(&denied).map_err(Failure::Transfer)? {
                    self.record.trashed(Some(trashed));
                }
            }
            Command::Restore { uris } => {
                for uri in uris {
                    let file = item(folder, &uri)?;
                    self.progress(&file, 0, 0);
                    let path = trash::restore(&file, &self.cancel)?;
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

fn check_folder(folder: &File) -> Result<()> {
    if folder
        .path()
        .is_some_and(|path| rover_lib::vaults::inside_locked(&path))
    {
        return Err(Failure::Message("rover-files-invalid-source"));
    }
    Ok(())
}

pub(super) fn worker(out: Sender) -> impl FnMut(&str, &str, &File) -> bool {
    let history = Rc::new(RefCell::new(history::History::default()));
    let active = Rc::new(RefCell::new(None::<(Cancellable, Option<Control>)>));
    move |topic, json, folder| {
        if let Some((cancel, engine)) = &*active.borrow() {
            match topic {
                "operation.cancel" => {
                    if let Some(engine) = engine {
                        engine.cancel();
                    }
                    cancel.cancel();
                    return true;
                }
                "operation.pause" => {
                    if let Some(engine) = engine {
                        engine.paused(json == "true");
                    }
                    return true;
                }
                "operation.resolve" => {
                    if let Some(engine) = engine
                        && let Ok((resolution, all)) =
                            serde_json::from_str::<(Resolution, bool)>(json)
                    {
                        engine.decide(resolution, all);
                    }
                    return true;
                }
                _ => {}
            }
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
        let target = folder.clone();
        let command = serde_json::from_str(json);
        let extracting = matches!(&command, Ok(Command::Extract { .. }));
        let engine = matches!(
            &command,
            Ok(Command::Transfer { .. }
                | Command::Undo
                | Command::Redo
                | Command::Compress { .. }
                | Command::Extract { .. })
        )
        .then(|| {
            let sender = out.clone();
            Transfer::new(move |op| {
                if let Some(end) = op.completed_at {
                    sender.send("operation.finished", &serde_json::json!({
                        "status": op.status, "phase": op.phase, "opType": op.op_type,
                        "destinationLabel": op.destination_label, "duration": end - op.started_at,
                        "leftOut": op.left_out, "totalItems": op.total_items,
                        "full": op.full.as_ref().map(|path| File::for_path(path).uri().to_string()),
                    }));
                } else {
                    sender.send("operation.transfer", op);
                }
            })
        });
        active.replace(Some((
            cancel.clone(),
            engine.as_ref().map(Transfer::control),
        )));
        glib::MainContext::ref_thread_default().spawn_local(async move {
            let job_cancel = cancel.clone();
            let mut job = Job {
                record: history::Record::default(),
                cancel,
                out: out.clone(),
                update: Instant::now(),
                engine,
                activity: None,
                index: 0,
                grouped: false,
            };
            let mut stacks = history.take();
            let (stacks, result) = gio::spawn_blocking(move || {
                let result = command
                    .map_err(|_| Failure::Message("rover-files-invalid-source"))
                    .and_then(|cmd| {
                        check_folder(&target)?;
                        stacks.run(&mut job, &target, cmd)
                    });
                if let Some(activity) = job.activity.take() {
                    let status = result.as_ref().map(|_| ()).map_err(|error| match error {
                        Failure::Io(e) => e.message().to_string(),
                        Failure::Message(id) => id.to_string(),
                        Failure::Transfer(e) => e.clone(),
                    });
                    activity.finish(status);
                }
                (stacks, result)
            })
            .await
            .expect("file operation worker");
            out.send("operation.history", &stacks.state());
            history.replace(stacks);
            active.take();
            let reversible = matches!(result, Ok((_, true)));
            let (items, error) = match result {
                Ok((items, _)) => (items, None),
                Err(Failure::Transfer(_)) if job_cancel.is_cancelled() => (Vec::new(), None),
                Err(Failure::Transfer(error)) => (Vec::new(), Some(error)),
                Err(Failure::Message(id)) => (Vec::new(), Some(id.to_string())),
                Err(Failure::Io(error))
                    if job_cancel.is_cancelled() || error.matches(gio::IOErrorEnum::Cancelled) =>
                {
                    (Vec::new(), None)
                }
                Err(Failure::Io(error)) => (Vec::new(), Some(error.message().to_owned())),
            };
            out.send("operation.transfer", &serde_json::Value::Null);
            out.send("operation.done", &(&items, &error, reversible));
            if extracting && error.is_none() && !items.is_empty() {
                archive::offer_apps(out, items);
            }
        });
        true
    }
}
