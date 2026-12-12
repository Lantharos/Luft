//! A machine's virtio balloon: memory its guest hands back by letting the
//! balloon driver hold it, which QEMU then returns to the computer.

use anyhow::{Context, Result};
use serde_json::json;

use super::args::BALLOON;
use super::run::Run;

/// What the guest's balloon driver says about its memory, in bytes.
pub struct Stats {
    pub available: u64,
}

/// Asks the guest to keep `bytes` of its memory and hand the rest back.
pub async fn hold_to(run: &Run, bytes: u64) -> Result<()> {
    run.qmp
        .call("balloon", json!({ "value": bytes }))
        .await
        .map(drop)
}

/// The memory the guest has now, without what its balloon holds.
pub async fn actual(run: &Run) -> Result<u64> {
    run.qmp
        .call("query-balloon", json!({}))
        .await?["actual"]
        .as_u64()
        .context("QEMU didn't say how much memory the machine has")
}

/// Has the guest's balloon driver send its memory statistics every
/// `seconds`, or stop with 0.
pub async fn report_every(run: &Run, seconds: u32) -> Result<()> {
    run.qmp
        .call(
            "qom-set",
            json!({ "path": BALLOON, "property": "guest-stats-polling-interval", "value": seconds }),
        )
        .await
        .map(drop)
}

pub async fn stats(run: &Run) -> Result<Stats> {
    let stats = run
        .qmp
        .call(
            "qom-get",
            json!({ "path": BALLOON, "property": "guest-stats" }),
        )
        .await?;
    Ok(Stats {
        available: stats["stats"]["stat-available-memory"]
            .as_u64()
            .context("The guest's balloon driver hasn't said how much memory it has free")?,
    })
}
