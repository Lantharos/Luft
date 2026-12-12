//! Dynamic memory for Windows, the way Hyper-V does it: Windows starts with
//! a few gigabytes, says through Hyper-V's dynamic memory what it has
//! committed and has to spare, and gets that and some room, added at once
//! when it needs more and ballooned away after a while when it needs less,
//! or at once when the computer runs short.

use std::sync::Arc;
use std::time::Duration;

use tokio::sync::watch;
use tokio::time::Instant;

use super::{GB, MB, room, stopped};
use crate::qemu::balloon::{self, Report};
use crate::qemu::run::Run;

const LEAST: u64 = 2 * GB;
/// More memory than that is only given or taken back when it's at least this much.
const STEP: u64 = 64 * MB;
const SHRINK_STEP: u64 = 512 * MB;
/// How long Windows has to need less before the balloon takes it.
const SETTLE: Duration = Duration::from_secs(15);

struct Balloon {
    run: Arc<Run>,
    total: u64,
    held_to: u64,
    lower_since: Option<Instant>,
}

impl Balloon {
    fn target(&self, report: &Report, pressure: bool) -> u64 {
        let used = report
            .committed
            .max(self.held_to.saturating_sub(report.available));
        (used + room(used, pressure)).clamp(LEAST, self.total)
    }

    async fn hold_to(&mut self, bytes: u64) {
        if balloon::hold_to(&self.run, bytes).await.is_ok() {
            self.held_to = bytes;
        }
        self.lower_since = None;
    }

    async fn follow(&mut self, report: &Report, pressure: bool) {
        let target = self.target(report, pressure);
        if target >= self.held_to + STEP {
            self.hold_to(target).await;
        } else if target + SHRINK_STEP <= self.held_to {
            let since = *self.lower_since.get_or_insert_with(Instant::now);
            if pressure || since.elapsed() >= SETTLE {
                self.hold_to(target).await;
            }
        } else {
            self.lower_since = None;
        }
    }
}

pub async fn follow(run: Arc<Run>, mut pressure: watch::Receiver<bool>, total: u64) {
    let Ok(held_to) = balloon::actual(&run).await else {
        return;
    };
    let mut balloon = Balloon {
        run: run.clone(),
        total,
        held_to,
        lower_since: None,
    };
    let mut reports = run.memory.subscribe();
    loop {
        tokio::select! {
            () = stopped(&run) => return,
            Ok(()) = reports.changed() => {
                let report = *reports.borrow_and_update();
                let short = *pressure.borrow();
                if let Some(report) = report {
                    balloon.follow(&report, short).await;
                }
            }
            Ok(()) = pressure.changed() => {
                let short = *pressure.borrow_and_update();
                let report = *reports.borrow();
                if let Some(report) = report {
                    balloon.follow(&report, short).await;
                }
            }
        }
    }
}
