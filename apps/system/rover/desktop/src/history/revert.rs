use std::io;
use std::path::PathBuf;

use luft_i18n::t;

use super::Step;
use crate::files::operations::OperationsQueue;
use crate::files::privileged::{self, Pair, arrived, create_dir_all, is_permission_error};
use crate::files::rename_no_replace;
use crate::files::transfer::Relocation;
use crate::files::trash::{self, Trashed};
use crate::l10n::L10N;

/// Steps this account may not take back itself, kept until the rest is done
/// so an administrator is asked once for each kind.
#[derive(Default)]
struct Denied {
    created: Vec<PathBuf>,
    moved: Vec<Pair>,
    trashed: Vec<Trashed>,
}

impl Denied {
    fn revert(self, reverted: &mut Vec<Step>) -> Result<(), String> {
        let trashed = trash::put_denied(&self.created)?;
        reverted.extend(trashed.into_iter().map(Step::Trashed));
        let moved = privileged::move_to(&self.moved);
        reverted.extend(
            self.moved
                .into_iter()
                .filter(|(from, to)| arrived(from, to))
                .map(|(from, to)| Step::Moved { from, to }),
        );
        moved?;
        let (restored, result) = trash::restore_denied(self.trashed);
        reverted.extend(restored.into_iter().map(Step::Created));
        result
    }
}

pub(super) fn revert(
    steps: Vec<Step>,
    queue: &OperationsQueue,
    id: &str,
) -> (Vec<Step>, Option<String>) {
    let mut reverted = Vec::with_capacity(steps.len());
    let mut denied = Denied::default();
    let mut relocation = Relocation::new(queue, id);
    let taken_back = steps
        .into_iter()
        .rev()
        .enumerate()
        .try_for_each(|(index, step)| {
            if !matches!(step, Step::Moved { .. }) {
                relocation.finish(&mut reverted)?;
            }
            queue.guard(id)?;
            queue.update_progress(id, None, 0, index);
            reverted.extend(revert_step(step, &mut relocation, &mut denied)?);
            Ok(())
        });
    let relocated = relocation.finish(&mut reverted);
    let error = taken_back
        .and(relocated)
        .and_then(|()| queue.commit(id))
        .and_then(|()| denied.revert(&mut reverted))
        .err();
    (reverted, error)
}

/// Takes one step back and answers how to do it again. One that waits for the
/// relocation or an administrator is answered for by them.
fn revert_step(
    step: Step,
    relocation: &mut Relocation,
    denied: &mut Denied,
) -> Result<Option<Step>, String> {
    match step {
        Step::Moved { from, to } => {
            if let Some(parent) = from.parent() {
                create_dir_all(parent)?;
            }
            match rename_no_replace(&to, &from) {
                Ok(()) => Ok(Some(Step::Moved { from: to, to: from })),
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => Err(t!(
                    L10N,
                    "rover-files-already-exists",
                    name = from.display().to_string()
                )),
                Err(error) if error.raw_os_error() == Some(libc::EXDEV) => {
                    relocation.add(&to, &from).map(|()| None)
                }
                Err(error) if is_permission_error(&error) => {
                    denied.moved.push((to, from));
                    Ok(None)
                }
                Err(error) => Err(error.to_string()),
            }
        }
        Step::Trashed(item) => Ok(trash::restore_or_defer(&item, &mut denied.trashed)?
            .then_some(Step::Created(item.original))),
        Step::Created(path) => {
            Ok(trash::put_or_defer(&path, &mut denied.created)?.map(Step::Trashed))
        }
    }
}
