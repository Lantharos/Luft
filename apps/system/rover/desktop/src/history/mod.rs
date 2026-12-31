pub mod native;
mod revert;

use std::path::PathBuf;
use std::sync::Arc;

use parking_lot::Mutex;

use crate::files::trash::Trashed;

#[derive(Debug, Clone)]
pub enum Step {
    Moved { from: PathBuf, to: PathBuf },
    Trashed(Trashed),
    Created(PathBuf),
}

/// What a piece of work did, kept even when it failed partway.
#[derive(Clone, Default)]
pub struct Steps(Arc<Mutex<Vec<Step>>>);

impl Steps {
    pub fn keep(&self, steps: Vec<Step>) {
        *self.0.lock() = steps;
    }

    fn take(&self) -> Vec<Step> {
        std::mem::take(&mut self.0.lock())
    }
}
