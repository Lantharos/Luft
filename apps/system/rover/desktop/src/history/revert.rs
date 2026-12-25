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
    fn into_steps(self) -> impl Iterator<Item = Step> {
        let created = self.created.into_iter().map(Step::Created);
        let moved = self
            .moved
            .into_iter()
            .map(|(to, from)| Step::Moved { from, to });
        let trashed = self.trashed.into_iter().map(Step::Trashed);
        trashed.chain(moved).chain(created)
    }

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

pub(super) struct Reverted {
    /// How to do again what was taken back.
    pub steps: Vec<Step>,
    /// What wasn't, because the operation stopped before it.
    pub left: Vec<Step>,
    pub error: Option<String>,
}

pub(super) fn revert(mut steps: Vec<Step>, queue: &OperationsQueue, id: &str) -> Reverted {
    let count = steps.len();
    let mut reverted = Vec::with_capacity(count);
    let mut denied = Denied::default();
    let mut relocation = Relocation::new(queue, id);
    let taken_back = loop {
        if let Err(cancelled) = queue.guard(id) {
            break Err(cancelled);
        }
        let Some(step) = steps.pop() else {
            break Ok(());
        };
        if !matches!(step, Step::Moved { .. })
            && let Err(error) = relocation.finish(&mut reverted)
        {
            steps.push(step);
            break Err(error);
        }
        queue.update_progress(id, None, 0, count - steps.len() - 1);
        match revert_step(step.clone(), &mut relocation, &mut denied) {
            Ok(done) => reverted.extend(done),
            Err(error) => {
                steps.push(step);
                break Err(error);
            }
        }
    };
    let relocated = relocation.finish(&mut reverted);
    let ready = taken_back.and(relocated).and_then(|()| queue.commit(id));
    if let Err(error) = ready {
        steps.extend(denied.into_steps());
        return Reverted {
            steps: reverted,
            left: steps,
            error: Some(error),
        };
    }
    let error = denied.revert(&mut reverted).err();
    Reverted {
        steps: reverted,
        left: Vec::new(),
        error,
    }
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

#[cfg(test)]
mod tests {
    use std::fs;

    use luft_app::Events;

    use super::*;
    use crate::files::operations::{OperationPhase, OperationType};

    #[test]
    fn a_cancelled_undo_leaves_the_rest_to_be_undone() {
        let scratch = tempfile::tempdir().unwrap();
        let (from, to) = (scratch.path().join("from"), scratch.path().join("to"));
        fs::write(&to, "contents").unwrap();
        let queue = OperationsQueue::new(Events::default());
        let id = queue.start(OperationType::Move, OperationPhase::Moving, 1);
        let moved = vec![Step::Moved {
            from: from.clone(),
            to: to.clone(),
        }];

        queue.cancel(&id);
        let stopped = revert(moved, &queue, &id);
        assert!(to.exists() && stopped.steps.is_empty() && stopped.error.is_some());
        assert!(matches!(stopped.left.as_slice(), [Step::Moved { .. }]));

        let id = queue.start(OperationType::Move, OperationPhase::Moving, 1);
        let done = revert(stopped.left, &queue, &id);
        assert!(from.exists() && done.left.is_empty() && done.error.is_none());
    }
}
