//! Linux guests hand back the pages they free on their own, through free
//! page reporting. Only when the computer runs short is the balloon held to
//! what they use, which makes them drop cache they could read again, and
//! let go once it has enough.

use std::sync::Arc;
use std::time::Duration;

use tokio::sync::watch;

use super::{room, stopped};
use crate::qemu::balloon;
use crate::qemu::run::Run;

const REPORT_EVERY: u32 = 2;

async fn squeeze(run: &Run, pressure: &mut watch::Receiver<bool>) {
    let _ = balloon::report_every(run, REPORT_EVERY).await;
    let mut held_to = u64::MAX;
    while *pressure.borrow() {
        if let (Ok(actual), Ok(stats)) = (balloon::actual(run).await, balloon::stats(run).await) {
            let used = actual.saturating_sub(stats.available);
            let target = used + room(used, true);
            if target < actual.min(held_to) && balloon::hold_to(run, target).await.is_ok() {
                held_to = target;
            }
        }
        tokio::select! {
            () = stopped(run) => return,
            _ = pressure.changed() => {}
            () = tokio::time::sleep(Duration::from_secs(u64::from(REPORT_EVERY))) => {}
        }
    }
    let _ = balloon::report_every(run, 0).await;
}

pub async fn follow(run: Arc<Run>, mut pressure: watch::Receiver<bool>, total: u64) {
    loop {
        tokio::select! {
            () = stopped(&run) => return,
            short = async { pressure.wait_for(|short| *short).await.is_ok() } => if !short { return },
        }
        squeeze(&run, &mut pressure).await;
        if !*run.alive.borrow() {
            return;
        }
        let _ = balloon::hold_to(&run, total).await;
    }
}
