use schelf_core::operations::OperationState;

use super::Entry;

impl Entry {
    fn keys(&self) -> impl Iterator<Item = &String> {
        std::iter::once(&self.operation.key).chain(&self.operation.members)
    }

    fn shares_an_app_with(&self, other: &Self) -> bool {
        self.keys()
            .any(|key| other.keys().any(|other| other == key))
    }
}

/// The next queued job that can run beside those already running. Jobs that download first run
/// side by side, the rest one at a time, and those for the same app in the order they came.
pub fn runnable(entries: &[Entry]) -> Option<usize> {
    let changing = entries.iter().any(|entry| {
        entry.operation.state == OperationState::Running && !entry.job.downloads_first()
    });
    (0..entries.len()).find(|&index| {
        let entry = &entries[index];
        entry.operation.state == OperationState::Queued
            && (entry.job.downloads_first() || !changing)
            && !entries[..index].iter().any(|earlier| {
                earlier.operation.state != OperationState::Failed
                    && earlier.shares_an_app_with(entry)
            })
    })
}

#[cfg(test)]
mod tests {
    use luft_software::task::Cancel;
    use schelf_core::operations::{Job, OperationState};

    use super::super::{Entry, Operation};
    use super::runnable;

    fn entry(key: &str, job: Job, state: OperationState) -> Entry {
        Entry {
            operation: Operation {
                id: 0,
                key: key.to_owned(),
                members: Vec::new(),
                title: key.to_owned(),
                action: job.action(),
                state,
                progress: None,
                error: None,
            },
            job,
            cancel: Cancel::default(),
        }
    }

    fn flathub(id: &str, state: OperationState) -> Entry {
        entry(id, Job::InstallFlathub { id: id.to_owned() }, state)
    }

    fn remove(id: &str, state: OperationState) -> Entry {
        entry(id, Job::RemoveAppImage { id: id.to_owned() }, state)
    }

    #[test]
    fn downloads_run_beside_the_one_job_that_changes_things() {
        use OperationState::{Queued, Running};
        let entries = [
            remove("a", Running),
            remove("b", Queued),
            flathub("c", Running),
            flathub("d", Queued),
        ];
        assert_eq!(runnable(&entries), Some(3));
        assert_eq!(runnable(&entries[..3]), None);
        assert_eq!(runnable(&entries[1..]), Some(0));
    }

    #[test]
    fn jobs_for_one_app_keep_their_order() {
        use OperationState::{Failed, Queued, Running};
        assert_eq!(
            runnable(&[flathub("a", Running), remove("a", Queued)]),
            None
        );
        assert_eq!(
            runnable(&[flathub("a", Failed), remove("a", Queued)]),
            Some(1)
        );
    }
}
