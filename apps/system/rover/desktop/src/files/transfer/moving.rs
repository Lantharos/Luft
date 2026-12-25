use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use luft_i18n::t;

use super::copy::{copy_to, parent};
use super::resolve::available_destination;
use super::tracker::Tracker;
use crate::files::operations::Resolution;
use crate::files::privileged::is_permission_error;
use crate::files::rename_no_replace;
use crate::history::Step;
use crate::l10n::L10N;

pub(super) fn move_to(
    source: &Path,
    mut target: PathBuf,
    tracker: &mut Tracker,
) -> Result<(), String> {
    tracker.guard()?;
    loop {
        match rename_no_replace(source, &target) {
            Ok(()) => return moved(source, target, tracker),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
                match tracker.resolve(source, &target)? {
                    Resolution::Skip => return tracker.mark_done(source),
                    Resolution::KeepBoth => {
                        target = available_destination(source, parent(&target))?;
                    }
                    Resolution::Replace => tracker.trash_existing(&target)?,
                    Resolution::Merge => return merge(source, &target, tracker),
                }
            }
            Err(error) if error.raw_os_error() == Some(libc::EXDEV) => {
                return copy_to(source, target, true, tracker);
            }
            Err(error) if is_permission_error(&error) => {
                if tracker.claims(&target) {
                    tracker.settle()?;
                    continue;
                }
                return tracker.defer(source, target);
            }
            Err(error) => return Err(error.to_string()),
        }
    }
}

/// Where the items of a move ended up, whatever they had to be called there.
pub(super) fn arrivals(plan: &[(PathBuf, PathBuf)], steps: &[Step]) -> Vec<String> {
    plan.iter()
        .filter_map(|(source, destination)| {
            let renamed = steps.iter().find_map(|step| match step {
                Step::Moved { from, to } if from == source => Some(to.clone()),
                _ => None,
            });
            let merged = || {
                let gone = source.symlink_metadata().is_err();
                source
                    .file_name()
                    .filter(|_| gone)
                    .map(|name| destination.join(name))
            };
            renamed.or_else(merged)
        })
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

fn moved(source: &Path, target: PathBuf, tracker: &mut Tracker) -> Result<(), String> {
    tracker.mark_done(&target)?;
    tracker.steps.push(Step::Moved {
        from: source.to_path_buf(),
        to: target,
    });
    Ok(())
}

fn merge(source: &Path, target: &Path, tracker: &mut Tracker) -> Result<(), String> {
    for child in fs::read_dir(source).map_err(|error| error.to_string())? {
        let child = child.map_err(|error| error.to_string())?.path();
        let name = child
            .file_name()
            .ok_or_else(|| t!(L10N, "rover-files-invalid-file-name"))?;
        move_to(&child, target.join(name), tracker)?;
    }
    tracker.leave(source);
    Ok(())
}
