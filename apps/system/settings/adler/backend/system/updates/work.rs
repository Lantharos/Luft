use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use adler::{Topic, Type};
use luft_software::progress::{Progress, Stage};
use luft_software::task::{Cancel, Task};
use luft_software::variant::{Channel, Variant};
use serde::Serialize;

use super::state::Updates;

/// What is changing on this computer right now.
pub static WORK: Topic<Option<UpdateWork>> = Topic::new("update-work");
pub static PROGRESS: Topic<Option<Progress>> = Topic::new("update-progress");
/// What went wrong last.
pub static PROBLEM: Topic<Option<String>> = Topic::new("update-problem");

#[derive(Serialize, Type, Clone, Copy, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum UpdateWork {
    Check,
    Download,
    Rollback,
    Channel { to: Channel },
    Switch { to: Variant },
    Firmware,
}

#[derive(Default)]
pub struct Active {
    cancel: Cancel,
    installing: AtomicBool,
}

impl Updates {
    pub fn idle(&self) -> bool {
        self.active.borrow().is_none()
    }

    /// Does one thing at a time, and says how it goes.
    pub async fn work(
        &self,
        work: UpdateWork,
        job: impl AsyncFnOnce(Task<'_>) -> Result<(), String>,
    ) {
        if !self.idle() {
            return;
        }
        let active = Arc::new(Active::default());
        self.active.replace(Some(active.clone()));
        let app = &self.app;
        app.send(&WORK, &Some(work));
        app.send(&PROGRESS, &None);
        app.send(&PROBLEM, &None);
        let report = |progress: Progress| {
            if progress.stage == Stage::Installing {
                active.installing.store(true, Ordering::Relaxed);
            }
            app.send(&PROGRESS, &Some(progress));
        };
        let done = job(Task {
            report: &report,
            cancel: &active.cancel,
        })
        .await;
        self.refresh(!matches!(work, UpdateWork::Download | UpdateWork::Firmware))
            .await;
        if let Err(error) = done
            && !active.cancel.is_cancelled()
        {
            app.send(&PROBLEM, &Some(error));
        }
        if matches!(work, UpdateWork::Check | UpdateWork::Firmware) {
            self.find_firmware().await;
        }
        self.active.take();
        app.send(&WORK, &None);
        self.finished.notify_one();
    }

    pub fn stop(&self) {
        if let Some(active) = &*self.active.borrow()
            && !active.installing.load(Ordering::Relaxed)
        {
            active.cancel.cancel();
        }
    }
}
