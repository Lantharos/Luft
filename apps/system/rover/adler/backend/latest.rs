use std::cell::RefCell;

use tokio::task::JoinHandle;

/// Work of which only the last is wanted: starting something stops what it was doing.
#[derive(Default)]
pub struct Latest(RefCell<Option<JoinHandle<()>>>);

impl Latest {
    pub fn run(&self, work: impl Future<Output = ()> + 'static) {
        self.stop();
        self.0.replace(Some(adler::spawn(work)));
    }

    pub fn stop(&self) {
        if let Some(previous) = self.0.take() {
            previous.abort();
        }
    }
}
