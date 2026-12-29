use std::fs::File;
use std::io::ErrorKind;
use std::path::Path;

use anyhow::Result;
use rustix::fs::{FlockOperation, flock};

use crate::errors::Busy;
use crate::paths;

const LOCK: &str = "system-disk.lock";

/// Held by whoever changes Luft's disk, one at a time.
pub struct Working {
    _held: File,
}

fn take(operation: FlockOperation) -> std::io::Result<Working> {
    paths::ensure_private(paths::RUNTIME)?;
    let file = File::create(Path::new(paths::RUNTIME).join(LOCK))?;
    flock(&file, operation)?;
    Ok(Working { _held: file })
}

pub fn claim() -> Result<Working> {
    match take(FlockOperation::NonBlockingLockExclusive) {
        Err(error) if error.kind() == ErrorKind::WouldBlock => Err(Busy.into()),
        taken => Ok(taken?),
    }
}

pub(crate) fn wait_claim() -> Result<Working> {
    Ok(take(FlockOperation::LockExclusive)?)
}
