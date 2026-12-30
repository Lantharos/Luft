use std::ffi::OsStr;
use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use luft_i18n::t;

use super::copy::parent;
use super::space::path_size;
use crate::encryption::vault;
use crate::files::entries::named_mime_type;
use crate::files::identity;
use crate::files::operations::{Conflict, ConflictItem, Decision, OperationsQueue, Resolution};
use crate::files::text::ending_at;
use crate::l10n::L10N;

#[derive(Default)]
pub(super) struct Resolver {
    pub forced: Option<Resolution>,
    files: Option<Resolution>,
    folders: Option<Resolution>,
}

impl Resolver {
    pub fn forced(resolution: Resolution) -> Self {
        Self {
            forced: Some(resolution),
            ..Self::default()
        }
    }

    pub fn resolve(
        &mut self,
        queue: &OperationsQueue,
        id: &str,
        source: &Path,
        target: &Path,
    ) -> Result<Resolution, String> {
        if is_itself(source, target) {
            return Ok(Resolution::KeepBoth);
        }
        if let Some(resolution) = self.forced {
            return Ok(resolution);
        }
        let merging = is_dir(source) && is_dir(target);
        let policy = if merging { self.folders } else { self.files };
        let Decision {
            resolution,
            apply_to_all,
        } = match policy {
            Some(resolution) => Decision {
                resolution,
                apply_to_all: false,
            },
            None => queue.ask(
                id,
                Conflict {
                    source: conflict_item(source),
                    target: conflict_item(target),
                },
            )?,
        };
        let resolution = match (resolution, merging) {
            (Resolution::Merge, false) => Resolution::Replace,
            (Resolution::Replace, true) => Resolution::Merge,
            (resolution, _) => resolution,
        };
        if resolution == Resolution::Replace && holds(target, source) {
            return Err(t!(
                L10N,
                "rover-operations-contains-it",
                path = source.display().to_string()
            ));
        }
        if apply_to_all {
            match resolution {
                Resolution::Replace => self.files = Some(resolution),
                Resolution::Merge => self.folders = Some(resolution),
                Resolution::Skip | Resolution::KeepBoth => {
                    self.files = Some(resolution);
                    self.folders = Some(resolution);
                }
            }
        }
        Ok(resolution)
    }
}

pub(crate) fn available_destination(source: &Path, destination: &Path) -> Result<PathBuf, String> {
    let name = source
        .file_name()
        .ok_or_else(|| t!(L10N, "rover-files-invalid-source"))?;
    let ending = if vault::is_vault(source) || !is_dir(source) {
        ending_at(name)
    } else {
        name.len()
    };
    Ok(available_name(name, ending, destination))
}

/// `name` in `destination`, numbered in front of its ending while that's taken.
pub(crate) fn available_name(name: &OsStr, ending: usize, destination: &Path) -> PathBuf {
    let (stem, ending) = name.as_bytes().split_at(ending);
    let mut target = destination.join(name);
    let mut counter = 1;
    while target.symlink_metadata().is_ok() {
        let mut numbered = OsStr::from_bytes(stem).to_os_string();
        numbered.push(format!(" ({counter})"));
        numbered.push(OsStr::from_bytes(ending));
        target = destination.join(numbered);
        counter += 1;
    }
    target
}

fn is_itself(source: &Path, target: &Path) -> bool {
    source.file_name() == target.file_name()
        && identity::of_folder(parent(source)) == identity::of_folder(parent(target))
}

fn holds(folder: &Path, item: &Path) -> bool {
    identity::of_item(folder).is_some_and(|folder| identity::around(parent(item)).contains(&folder))
}

fn is_dir(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|metadata| metadata.is_dir())
}

fn conflict_item(path: &Path) -> ConflictItem {
    let metadata = fs::symlink_metadata(path).ok();
    let is_dir = metadata.as_ref().is_some_and(fs::Metadata::is_dir);
    let name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default();
    ConflictItem {
        path: path.to_string_lossy().into_owned(),
        mime_type: (!is_dir).then(|| named_mime_type(&name)).flatten(),
        name,
        is_dir,
        size: if is_dir {
            path_size(path)
        } else {
            metadata.as_ref().map_or(0, fs::Metadata::len)
        },
        modified: metadata
            .and_then(|metadata| metadata.modified().ok())
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_secs() as i64),
    }
}
