use crate::l10n::L10N;
use luft_i18n::t;
use std::fs::File;
use std::io::{self, Read, Write};
use std::os::fd::AsRawFd;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use crate::actions::mounting;
use crate::events::{Event, Events};
use serde::Serialize;

use crate::udisks::{self, BLOCK, no_options};

const CHUNK: usize = 4 * 1024 * 1024;
const IN_FLIGHT: u64 = 4 * CHUNK as u64;
const REPORT_EVERY: Duration = Duration::from_millis(250);

pub enum Direction {
    Create {
        source: File,
        output: File,
        destination: PathBuf,
        size: u64,
        /// What to mount again once it's saved.
        mounted: Vec<String>,
    },
    Restore {
        input: File,
        target: File,
        size: u64,
    },
}

impl Direction {
    pub fn reason(&self) -> String {
        match self {
            Self::Create { .. } => t!(L10N, "disks-hold-saving-image"),
            Self::Restore { .. } => t!(L10N, "disks-hold-writing-image"),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageProgress {
    block: String,
    restoring: bool,
    copied: u64,
    total: u64,
    rate: u64,
    finished: bool,
    error: Option<String>,
}

pub fn run(events: &Events, block: &str, direction: Direction, cancelled: &AtomicBool) {
    let restoring = matches!(direction, Direction::Restore { .. });
    let report = |copied: u64, total: u64, rate: u64, finished: bool, error: Option<String>| {
        events.emit(Event::Image(ImageProgress {
            block: block.to_owned(),
            restoring,
            copied,
            total,
            rate,
            finished,
            error,
        }));
    };
    let outcome = match direction {
        Direction::Create {
            mut source,
            mut output,
            destination,
            size,
            mounted,
        } => {
            let total = source
                .metadata()
                .map(|meta| meta.len())
                .ok()
                .filter(|size| *size > 0)
                .unwrap_or(size);
            let copied = pump(&mut source, &mut output, total, cancelled, &report);
            if copied.is_err() {
                let _ = std::fs::remove_file(&destination);
            }
            drop(source);
            luft_app::block_on(mounting::mount_again(&mounted));
            copied.map(|copied| (copied, total))
        }
        Direction::Restore {
            mut input,
            mut target,
            size,
        } => {
            let copied = pump(&mut input, &mut target, size, cancelled, &report);
            let _ = luft_app::block_on(udisks::run(block, BLOCK, "Rescan", &(no_options(),)));
            copied.map(|copied| (copied, size))
        }
    };
    match outcome {
        Ok((copied, total)) => report(copied, total, 0, true, None),
        Err(error) => report(0, 0, 0, true, Some(error)),
    }
}

/// Hands what was written at `offset` to the drive, and with `wait` returns
/// once the drive has taken it.
fn write_out(file: &File, offset: u64, length: u64, wait: bool) -> io::Result<()> {
    let flags = if wait {
        libc::SYNC_FILE_RANGE_WAIT_BEFORE
            | libc::SYNC_FILE_RANGE_WRITE
            | libc::SYNC_FILE_RANGE_WAIT_AFTER
    } else {
        libc::SYNC_FILE_RANGE_WRITE
    };
    let (offset, length) = (offset as i64, length as i64);
    if unsafe { libc::sync_file_range(file.as_raw_fd(), offset, length, flags) } == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

/// Copies with only the last few chunks still on their way to the drive, so
/// progress is what the drive holds and cancelling takes effect at once.
fn pump(
    from: &mut File,
    to: &mut File,
    total: u64,
    cancelled: &AtomicBool,
    report: &impl Fn(u64, u64, u64, bool, Option<String>),
) -> Result<u64, String> {
    let mut buffer = vec![0_u8; CHUNK];
    let started = Instant::now();
    let mut reported = Instant::now();
    let mut copied = 0_u64;
    let mut settled = 0_u64;
    report(0, total, 0, false, None);
    loop {
        if cancelled.load(Ordering::Relaxed) {
            return Err(udisks::CANCELLED.to_owned());
        }
        let read = from.read(&mut buffer).map_err(|error| error.to_string())?;
        if read == 0 {
            break;
        }
        to.write_all(&buffer[..read])
            .map_err(|error| error.to_string())?;
        write_out(to, copied, read as u64, false).map_err(|error| error.to_string())?;
        copied += read as u64;
        if let Some(arrived @ 1..) = copied.checked_sub(settled + IN_FLIGHT) {
            write_out(to, settled, arrived, true).map_err(|error| error.to_string())?;
            settled += arrived;
        }
        if reported.elapsed() >= REPORT_EVERY {
            reported = Instant::now();
            let rate = (settled as f64 / started.elapsed().as_secs_f64()) as u64;
            report(settled, total, rate, false, None);
        }
    }
    to.sync_all().map_err(|error| error.to_string())?;
    Ok(copied)
}
