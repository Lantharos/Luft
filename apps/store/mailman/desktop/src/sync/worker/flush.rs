use luft_i18n::t;

use super::{SyncState, Worker};
use crate::events::RETURNED;
use crate::l10n::L10N;
use crate::protocols::Failure;
use crate::sync::ops::{self, Operation};

const GIVE_UP_AFTER: i64 = 5;

/// When to offer the server the drafts it has refused and the uploads that broke
/// the connection before, which stay on this computer until it takes them.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Kept {
    Now,
    Later,
}

impl Worker {
    /// Makes the changes waiting for the server, oldest first. A lost
    /// connection stops here and leaves the rest for the next one, unless it's
    /// always lost on the same upload. What the server refuses again and again
    /// is given up on.
    pub(super) fn flush(&mut self, kept: Kept) -> Result<(), String> {
        let mut queued = self.shared.store.queued(self.account.id)?;
        if kept == Kept::Later {
            queued.retain(|item| item.attempts < GIVE_UP_AFTER);
        }
        if queued.is_empty() {
            return Ok(());
        }
        let mut returned = Vec::new();
        for item in queued {
            let Ok(operation) = serde_json::from_str::<Operation>(&item.operation) else {
                self.shared.store.dequeue(item.id)?;
                continue;
            };
            self.connect()?;
            let applied = self.with_remote(|remote, context| remote.apply(context, &operation));
            let (error, lost) = match applied {
                Ok(()) => {
                    self.shared.store.dequeue(item.id)?;
                    continue;
                }
                Err(Failure::Refused(error)) => (error, false),
                Err(Failure::Lost(error)) if operation.uploads() => {
                    self.connection = None;
                    (error, true)
                }
                Err(Failure::Lost(error)) => return Err(error),
            };
            if item.attempts + 1 < GIVE_UP_AFTER {
                self.shared.store.attempted(item.id)?;
                return Err(error);
            }
            let is_draft = matches!(operation, Operation::Draft { .. });
            if is_draft && item.attempts + 1 == GIVE_UP_AFTER {
                self.shared.events.emit(
                    RETURNED,
                    t!(L10N, "mailman-error-draft-not-uploaded", error = &error),
                );
            }
            if is_draft || lost {
                self.shared.store.attempted(item.id)?;
                continue;
            }
            self.shared.store.dequeue(item.id)?;
            match ops::give_up(&self.shared.store, &operation, &error)? {
                Some(gave_up) => {
                    self.shared.events.emit(RETURNED, gave_up.message);
                    returned.extend(gave_up.resync);
                }
                None => self.status(SyncState::Error, Some(error)),
            }
        }
        self.changed();
        for mailbox in returned {
            if let Some(mailbox) = self.shared.store.mailbox(mailbox)? {
                self.sync_mailbox(&mailbox)?;
            }
        }
        Ok(())
    }
}
