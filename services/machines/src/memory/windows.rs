//! Dynamic memory for Windows: it starts with a few gigabytes, its guest
//! agent says what Windows has committed and has to spare, and the balloon
//! gives it that and some room, at once when it needs more and after a
//! while when it needs less, or at once when the computer runs short.

use std::sync::Arc;
use std::time::Duration;

use luft_machines::guest::MemoryNeed;
use tokio::sync::{mpsc, watch};
use tokio::time::Instant;

use super::{GB, MB, room, stopped};
use crate::guest;
use crate::qemu::balloon;
use crate::qemu::run::Run;

const STARTING: u64 = 4 * GB;
/// Windows Setup gets what Windows 11 asks a computer to have, and more.
const INSTALLING: u64 = 8 * GB;
const LEAST: u64 = 2 * GB;
/// More memory than that is only given or taken back when it's at least this much.
const STEP: u64 = 64 * MB;
const SHRINK_STEP: u64 = 512 * MB;
/// How long Windows has to need less before the balloon takes it.
const SETTLE: Duration = Duration::from_secs(15);
const RECONNECT_AFTER: Duration = Duration::from_secs(2);

struct Balloon {
    run: Arc<Run>,
    total: u64,
    held_to: u64,
    lower_since: Option<Instant>,
}

impl Balloon {
    fn target(&self, need: &MemoryNeed, actual: u64, pressure: bool) -> u64 {
        let used = need.committed.max(actual.saturating_sub(need.available));
        let mut target = used + room(used, pressure);
        if need.low {
            target += GB;
        }
        target.clamp(LEAST, self.total)
    }

    async fn hold_to(&mut self, bytes: u64) {
        if balloon::hold_to(&self.run, bytes).await.is_ok() {
            self.held_to = bytes;
        }
        self.lower_since = None;
    }

    async fn follow(&mut self, need: &MemoryNeed, pressure: bool) {
        let Ok(actual) = balloon::actual(&self.run).await else {
            return;
        };
        let target = self.target(need, actual, pressure);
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

pub async fn follow(
    run: Arc<Run>,
    mut pressure: watch::Receiver<bool>,
    total: u64,
    installing: bool,
) {
    let mut ready = run.ready.subscribe();
    let Ok(actual) = balloon::actual(&run).await else {
        return;
    };
    let mut balloon = Balloon {
        run: run.clone(),
        total,
        held_to: actual,
        lower_since: None,
    };
    if actual >= total {
        balloon
            .hold_to(if installing { INSTALLING } else { STARTING }.min(total))
            .await;
    }
    loop {
        tokio::select! {
            () = stopped(&run) => return,
            ready = async { ready.wait_for(|ready| *ready).await.is_ok() } => if !ready { return },
        }
        let Ok(mut needs) = guest::memory(&run).await else {
            tokio::select! {
                () = stopped(&run) => return,
                () = tokio::time::sleep(RECONNECT_AFTER) => continue,
            }
        };
        let (said, mut needs_said) = mpsc::channel(1);
        tokio::spawn(async move {
            while let Ok(need) = needs.next().await {
                if said.send(need).await.is_err() {
                    break;
                }
            }
        });
        let mut last = None;
        loop {
            tokio::select! {
                () = stopped(&run) => return,
                need = needs_said.recv() => match need {
                    Some(need) => {
                        let short = *pressure.borrow();
                        balloon.follow(&need, short).await;
                        last = Some(need);
                    }
                    None if last.is_some() => break,
                    None => return,
                },
                Ok(()) = pressure.changed() => {
                    let short = *pressure.borrow_and_update();
                    if let Some(need) = &last {
                        balloon.follow(need, short).await;
                    }
                }
            }
        }
    }
}
