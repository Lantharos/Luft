mod apps;
mod compress;
mod extract;
mod listing;
pub use extract::{is_archive, unpack_archive};
pub use listing::{ArchiveListing, archive_listing};

use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::thread;

use luft_i18n::t;

use crate::files::operations::{OperationPhase, OperationType, OperationsQueue, Progress};
use crate::files::privileged::remove_path;
use crate::files::text::{ending_at, first_name, name_of};
use crate::files::transfer::{available_destination, available_name, path_size};
use crate::history::{History, Step};
use crate::l10n::L10N;
pub use apps::offer as offer_app;
pub use compress::ArchiveFormat;

pub fn compress(
    paths: Vec<String>,
    destination: String,
    name: String,
    format: ArchiveFormat,
    queue: &OperationsQueue,
    history: &History,
) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() || name.contains('/') {
        return Err(t!(L10N, "rover-archives-name-needed"));
    }
    let destination = PathBuf::from(destination);
    let file_name = format!("{name}.{}", format.extension());
    let sources: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
    let id = queue.start(
        OperationType::Compress,
        OperationPhase::Compressing,
        sources.len(),
    );
    let queue = queue.clone();
    let history = history.clone();
    let operation_id = id.clone();
    thread::spawn(move || {
        let total = sources.iter().map(|source| path_size(source)).sum();
        queue.set_totals(&operation_id, total, sources.len());
        let progress = Progress::new(&queue, &operation_id);
        let result = create_unique(&destination, &file_name).and_then(|(target, output)| {
            match compress::write(format, &sources, output, &progress) {
                Ok(()) => Ok(target),
                Err(error) => {
                    let _ = fs::remove_file(&target);
                    Err(error.to_string())
                }
            }
        });
        if let Ok(target) = &result {
            history.record(
                t!(
                    L10N,
                    "rover-history-compressed",
                    count = paths.len(),
                    name = first_name(&paths),
                    archive = name_of(target)
                ),
                t!(
                    L10N,
                    "rover-history-trashed",
                    count = 1,
                    name = name_of(target)
                ),
                vec![Step::Created(target.clone())],
                false,
            );
        }
        let _ = queue.finish(&operation_id, result.map(drop));
    });
    Ok(id)
}

pub fn extract(
    paths: Vec<String>,
    destination: String,
    queue: &OperationsQueue,
    history: &History,
) -> Result<String, String> {
    let destination = PathBuf::from(destination);
    let archives = paths
        .iter()
        .map(|path| {
            let path = PathBuf::from(path);
            extract::detect(&path)
                .map(|(format, stem)| (path.clone(), format, stem))
                .ok_or_else(|| t!(L10N, "rover-archives-unknown", name = name_of(&path)))
        })
        .collect::<Result<Vec<_>, String>>()?;
    let id = queue.start(
        OperationType::Extract,
        OperationPhase::Extracting,
        archives.len(),
    );
    let queue = queue.clone();
    let history = history.clone();
    let operation_id = id.clone();
    thread::spawn(move || {
        let total = archives.iter().map(|(path, _, _)| path_size(path)).sum();
        queue.set_totals(&operation_id, total, 0);
        let progress = Progress::new(&queue, &operation_id);
        let mut created = Vec::new();
        let result = archives.iter().try_for_each(|(archive, format, stem)| {
            let staging = staging(&destination).map_err(|error| error.to_string())?;
            let unpacked = extract::unpack(*format, archive, stem, &staging, &progress)
                .map_err(|error| error.to_string())
                .and_then(|()| settle(&staging, &destination, stem));
            match unpacked {
                Ok(target) => {
                    created.push(target);
                    Ok(())
                }
                Err(error) => {
                    let _ = remove_path(&staging);
                    Err(error)
                }
            }
        });
        queue.set_created(
            &operation_id,
            created
                .iter()
                .map(|path| path.to_string_lossy().into_owned())
                .collect(),
        );
        history.record(
            t!(
                L10N,
                "rover-history-extracted",
                count = paths.len(),
                name = first_name(&paths)
            ),
            t!(L10N, "rover-history-extracted-trashed"),
            created.into_iter().map(Step::Created).collect(),
            false,
        );
        let _ = queue.finish(&operation_id, result);
    });
    Ok(id)
}

fn staging(destination: &Path) -> io::Result<PathBuf> {
    let folder = destination.join(format!(".rover-extract-{:016x}", getrandom::u64()?));
    fs::create_dir(&folder)?;
    Ok(folder)
}

fn settle(staging: &Path, destination: &Path, stem: &str) -> Result<PathBuf, String> {
    let children: Vec<PathBuf> = fs::read_dir(staging)
        .map_err(|error| error.to_string())?
        .map(|entry| entry.map(|entry| entry.path()))
        .collect::<io::Result<_>>()
        .map_err(|error| error.to_string())?;
    let (source, target) = match children.as_slice() {
        [only] => (only.as_path(), available_destination(only, destination)?),
        _ => (
            staging,
            available_name(stem.as_ref(), stem.len(), destination),
        ),
    };
    fs::rename(source, &target).map_err(|error| error.to_string())?;
    if source != staging {
        let _ = fs::remove_dir(staging);
    }
    Ok(target)
}

fn create_unique(destination: &Path, file_name: &str) -> Result<(PathBuf, File), String> {
    loop {
        let target = available_name(
            file_name.as_ref(),
            ending_at(file_name.as_ref()),
            destination,
        );
        match File::create_new(&target) {
            Ok(file) => return Ok((target, file)),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error.to_string()),
        }
    }
}
