//! Machines share the computer's memory the way apps do: each sees most of
//! it, takes pages only as it touches them and gives back what it frees.
//! Linux guests report freed pages to the balloon themselves; Windows says
//! what it needs through its guest agent and its balloon is kept there, the
//! way Hyper-V's dynamic memory does it. When the computer runs short, both
//! are held to what they use.

mod linux;
pub mod pressure;
pub mod usage;
mod windows;

use std::sync::Arc;

use luft_machines::types::{Kind, Memory};

use crate::hub::Hub;
use crate::qemu::run::Run;

const MB: u64 = 1 << 20;
const GB: u64 = 1 << 30;

/// What a guest using `used` bytes is left beyond them: a fifth more and at
/// least a gigabyte, or a twentieth and at least 256 MB while the computer
/// runs short.
fn room(used: u64, pressure: bool) -> u64 {
    if pressure {
        (used / 20).max(256 * MB)
    } else {
        (used / 5).max(GB)
    }
}

async fn stopped(run: &Run) {
    let _ = run.alive.subscribe().wait_for(|alive| !alive).await;
}

/// Keeps a running machine's balloon where its guest needs it, until it stops.
pub fn follow(hub: &Arc<Hub>, id: &str, run: &Arc<Run>) {
    let Ok(config) = hub.config(id) else {
        return;
    };
    if matches!(config.limits.memory, Memory::Reserved { .. }) {
        return;
    }
    let total = u64::from(config.memory_mb(&hub.host)) * MB;
    let pressure = hub.pressure.subscribe();
    match config.kind {
        Kind::Windows => {
            tokio::spawn(windows::follow(
                run.clone(),
                pressure,
                total,
                config.installing,
            ));
        }
        Kind::Luft => {
            tokio::spawn(linux::follow(run.clone(), pressure, total));
        }
        Kind::Disc => {}
    }
}
