//! A machine's limits as the command line takes and shows them.

use luft_machines::types::{Limits, Machine, Memory};

use crate::output::bytes;

const MB: u64 = 1 << 20;

pub fn from_options(memory: Option<u32>, reserve: bool, processors: Option<u32>) -> Limits {
    let memory = match (memory, reserve) {
        (None, _) => Memory::Shared,
        (Some(mb), false) => Memory::Capped { mb },
        (Some(mb), true) => Memory::Reserved { mb },
    };
    Limits { memory, processors }
}

/// Such as "up to 8.6 GB, 4 processors" or "shared".
pub fn described(machine: &Machine) -> String {
    let memory = match machine.limits.memory {
        Memory::Shared => "shared memory".to_owned(),
        Memory::Capped { mb } => format!("up to {}", bytes(u64::from(mb) * MB)),
        Memory::Reserved { mb } => format!("{} reserved", bytes(u64::from(mb) * MB)),
    };
    match machine.limits.processors {
        Some(processors) => format!("{memory}, up to {processors} processors"),
        None => memory,
    }
}

/// Such as "using 3.1 GB and 0.4 processors", while it runs.
pub fn usage(machine: &Machine) -> Option<String> {
    machine.usage.map(|usage| {
        format!(
            "using {} and {:.1} processors",
            bytes(usage.memory),
            usage.processors
        )
    })
}
