use std::sync::mpsc::{RecvTimeoutError, channel};
use std::time::Duration;

use crate::system::host::command::Tool;

const TICK: Duration = Duration::from_secs(1);
const LOGGED_EVERY: u64 = 10;

pub(super) fn show(arguments: &[&str]) {
    let _ = Tool::new("sushictl").args(arguments).status();
}

/// The splash's progress bar for one long step of a startup.
pub(super) struct Bar {
    step: &'static str,
    shown: Option<u64>,
}

impl Bar {
    pub fn new(step: &'static str) -> Self {
        Self { step, shown: None }
    }

    pub fn show(&mut self, percent: u64) {
        let percent = percent.min(99);
        if self.shown == Some(percent) {
            return;
        }
        show(&["progress", &percent.to_string()]);
        let logged = percent / LOGGED_EVERY;
        if self.shown.is_none_or(|shown| logged > shown / LOGGED_EVERY) {
            eprintln!("{}: {}%", self.step, logged * LOGGED_EVERY);
        }
        self.shown = Some(percent);
    }

    /// Shows how far `work` is while it runs.
    pub fn follow<T>(
        mut self,
        percent: impl Fn() -> Option<u64> + Send,
        work: impl FnOnce() -> T,
    ) -> T {
        let (working, finished) = channel::<()>();
        std::thread::scope(|scope| {
            scope.spawn(move || {
                while finished.recv_timeout(TICK) == Err(RecvTimeoutError::Timeout) {
                    if let Some(percent) = percent() {
                        self.show(percent);
                    }
                }
            });
            let result = work();
            drop(working);
            result
        })
    }
}
