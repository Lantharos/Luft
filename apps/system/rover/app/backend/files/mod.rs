pub mod archive;
mod history;
pub mod inspect;
pub mod jobs;
pub mod measure;
pub mod removal;
mod transfer;

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Component, Path, PathBuf};
use std::time::{Duration, Instant};

use adler::{Channel, Type};
use gio::prelude::*;
use gio::{Cancellable, File, FileCopyFlags, FileCreateFlags, FileQueryInfoFlags, glib};
use luft_i18n::t;
use rover_lib::transfers::{Activity, OperationType, Transfer};
use rover_lib::vaults;
use serde::Deserialize;

use crate::apps::rover::{L10N, ROVER};
use jobs::News;

/// Something to do with files.
#[derive(Deserialize, Type)]
#[serde(tag = "action", rename_all = "camelCase")]
pub enum Command {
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
    /// Deletes files where they are, for places without a trash.
    Delete {
        uris: Vec<String>,
    },
    Restore {
        uris: Vec<String>,
    },
    /// Deletes files that are in the trash.
    Empty {
        uris: Vec<String>,
    },
}

impl Command {
    /// Whether it may take long enough to say how far it is.
    fn transfers(&self) -> bool {
        !matches!(
            self,
            Self::Folder { .. }
                | Self::File { .. }
                | Self::Rename { .. }
                | Self::RenameMany { .. }
                | Self::Permissions { .. }
        )
    }
}

#[derive(Debug)]
enum Failure {
    /// These have no trash to go to.
    Trashless,
    /// What was to be done again or undone isn't how it was left.
    Stale,
    Message(String),
}

impl Failure {
    fn taken() -> Self {
        Self::Message(t!(L10N, "rover-files-name-taken"))
    }

    fn invalid_source() -> Self {
        Self::Message(t!(L10N, "rover-files-invalid-source"))
    }

    fn invalid_name() -> Self {
        Self::Message(t!(L10N, "rover-files-invalid-file-name"))
    }

    /// What to tell people, where there is more to tell than that there is no trash.
    fn message(&self) -> Option<String> {
        match self {
            Self::Trashless => None,
            Self::Stale => Some(t!(ROVER, "rover-history-changed")),
            Self::Message(message) => Some(message.clone()),
        }
    }
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        Self::Message(message)
    }
}

impl From<glib::Error> for Failure {
    fn from(error: glib::Error) -> Self {
        if error.matches(gio::IOErrorEnum::Exists) {
            Self::taken()
        } else {
            Self::Message(error.message().to_owned())
        }
    }
}

impl From<std::io::Error> for Failure {
    fn from(error: std::io::Error) -> Self {
        if error.kind() == std::io::ErrorKind::AlreadyExists {
            return Self::taken();
        }
        Self::Message(error.to_string())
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
        return Err(Failure::invalid_name());
    }
    Ok(folder.child_for_display_name(name)?)
}

fn renamed(folder: &File, source: &File, name: &str) -> Result<File> {
    let target = child(folder, name)?;
    if let Some(path) = source.path() {
        let renamed = vaults::keep_hidden_suffix(&path, name);
        return Ok(folder.child(renamed));
    }
    Ok(target)
}

/// Something in the open folder, or found by a search below it.
fn item(folder: &File, uri: &str) -> Result<File> {
    let file = File::for_uri(uri);
    if !file.has_prefix(folder) {
        return Err(Failure::invalid_source());
    }
    check_folder(&parent(&file)?)?;
    Ok(file)
}

fn parent(file: &File) -> Result<File> {
    file.parent().ok_or_else(Failure::invalid_source)
}

fn local(file: &File) -> Result<PathBuf> {
    file.path().ok_or_else(Failure::invalid_source)
}

fn stage(folder: &Path) -> Result<tempfile::TempDir> {
    Ok(tempfile::Builder::new()
        .prefix(".rover-")
        .permissions(fs::Permissions::from_mode(0o700))
        .tempdir_in(folder)?)
}

fn publish(staged: &Path, target: &File) -> Result<()> {
    use rustix::fs::{CWD, RenameFlags, renameat_with};
    use rustix::io::Errno;
    let path = local(target)?;
    match renameat_with(CWD, staged, CWD, &path, RenameFlags::NOREPLACE) {
        Err(Errno::INVAL | Errno::NOSYS | Errno::OPNOTSUPP) if !target.is_native() => {
            if path.symlink_metadata().is_ok() {
                return Err(Failure::taken());
            }
            fs::rename(staged, path)?;
        }
        renamed => renamed.map_err(std::io::Error::from)?,
    }
    Ok(())
}

const COPY: FileCopyFlags = FileCopyFlags::NOFOLLOW_SYMLINKS;
const LINK: FileQueryInfoFlags = FileQueryInfoFlags::NOFOLLOW_SYMLINKS;

/// One thing being done to files, away from the app's own thread.
struct Job {
    record: history::Record,
    cancel: Cancellable,
    told: Channel<News>,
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
        self.told.send(News::Step {
            name: name.map(Into::into),
            fraction: (total > 0).then_some(done as f64 / total as f64),
        });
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
            activity.check()?;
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
                    rover_lib::create_empty_folder(&path)?;
                } else {
                    file.make_directory(Some(&self.cancel))?;
                }
                self.record.created(&file);
                selected.push(file.uri().into());
            }
            Command::File { name } => {
                let file = child(folder, &name)?;
                if let Some(path) = file.path().filter(|_| file.is_native()) {
                    rover_lib::create_empty_file(&path)?;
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
                    rover_lib::rename_entry(&local(&file)?, &local(&dest)?)?;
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
                let (id, previous) = inspect::permissions(&target, &identity, mode)?;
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
            Command::Trash { uris } => self.trash(&uris)?,
            Command::Delete { uris } => self.delete(&uris)?,
            Command::Restore { uris } => return self.restore(&uris),
            Command::Empty { uris } => self.empty(&uris)?,
        }
        Ok(selected)
    }
}

fn check_folder(folder: &File) -> Result<()> {
    if folder
        .path()
        .is_some_and(|path| vaults::inside_locked(&path))
    {
        return Err(Failure::invalid_source());
    }
    Ok(())
}
