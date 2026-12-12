//! What a running machine takes from the computer, read from its scope's
//! cgroup: the memory that's its own, leaving out page cache it shares with
//! other machines or could drop, and the processor time it used since the
//! last look.

use std::path::{Path, PathBuf};
use std::time::Instant;

use luft_machines::types::Usage;

use crate::hub::Hub;

const CGROUPS: &str = "/sys/fs/cgroup";
const MB: u64 = 1 << 20;
/// Changes smaller than these aren't worth telling apps about.
const MEMORY_STEP: u64 = 32 * MB;
const PROCESSORS_STEP: f64 = 0.05;

pub struct Sample {
    at: Instant,
    processor_usec: u64,
}

fn cgroup(run: &Path) -> Option<PathBuf> {
    let pid = std::fs::read_to_string(run.join("qemu.pid")).ok()?;
    let cgroup = std::fs::read_to_string(format!("/proc/{}/cgroup", pid.trim())).ok()?;
    let path = cgroup.lines().find_map(|line| line.strip_prefix("0::"))?;
    Some(Path::new(CGROUPS).join(path.trim_start_matches('/')))
}

fn processor_usec(cgroup: &Path) -> Option<u64> {
    std::fs::read_to_string(cgroup.join("cpu.stat"))
        .ok()?
        .lines()
        .find_map(|line| line.strip_prefix("usage_usec "))?
        .parse()
        .ok()
}

fn memory(cgroup: &Path) -> Option<u64> {
    let stat = std::fs::read_to_string(cgroup.join("memory.stat")).ok()?;
    let field = |name: &str| {
        stat.lines()
            .find_map(|line| line.strip_prefix(name)?.strip_prefix(' '))
            .and_then(|value| value.parse::<u64>().ok())
    };
    Some(field("anon")? + field("shmem")?)
}

fn differs(before: Option<Usage>, now: Usage) -> bool {
    before.is_none_or(|before| {
        before.memory.abs_diff(now.memory) >= MEMORY_STEP
            || (before.processors - now.processors).abs() >= PROCESSORS_STEP
    })
}

/// Looks again at what a machine takes, and tells apps when it changed.
pub async fn refresh(hub: &Hub, id: &str) {
    let Some(cgroup) = cgroup(&hub.paths.run(id)) else {
        return;
    };
    let (Some(memory), Some(processor_usec)) = (memory(&cgroup), processor_usec(&cgroup)) else {
        return;
    };
    let now = Sample {
        at: Instant::now(),
        processor_usec,
    };
    let changed = hub.with(id, |entry| {
        let processors = entry.sampled.as_ref().map_or(0.0, |before| {
            let busy = now.processor_usec.saturating_sub(before.processor_usec) as f64;
            busy / now.at.duration_since(before.at).as_micros().max(1) as f64
        });
        let usage = Usage { memory, processors };
        let changed = entry.sampled.is_some() && differs(entry.usage, usage);
        if changed || entry.usage.is_none() {
            entry.usage = Some(usage);
        }
        entry.sampled = Some(now);
        changed
    });
    if changed.unwrap_or(false) {
        hub.changed(id).await;
    }
}
