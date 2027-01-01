use std::collections::VecDeque;
use std::fs::File;
use std::io;
use std::ops::Range;
use std::os::fd::AsRawFd;
use std::os::unix::fs::FileExt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::sync_channel;
use std::thread;
use std::time::{Duration, Instant};

use crate::udisks;

const CHUNK: u64 = 4 * 1024 * 1024;
const BUFFERS: usize = 4;
const IN_FLIGHT: usize = 4;
const REPORT_EVERY: Duration = Duration::from_millis(250);

/// How many bytes the drive holds so far, and how many arrive in a second.
pub struct Progress {
    pub copied: u64,
    pub rate: u64,
}

pub fn length(spans: &[Range<u64>]) -> u64 {
    spans.iter().map(|span| span.end - span.start).sum()
}

fn chunks(spans: &[Range<u64>]) -> impl Iterator<Item = Range<u64>> {
    spans.iter().flat_map(|span| {
        let end = span.end;
        (span.start..end)
            .step_by(CHUNK as usize)
            .map(move |start| start..end.min(start + CHUNK))
    })
}

/// Hands a stretch that was written to the drive, and with `wait` returns once
/// the drive has taken it.
fn write_out(file: &File, span: &Range<u64>, wait: bool) -> io::Result<()> {
    let flags = if wait {
        libc::SYNC_FILE_RANGE_WAIT_BEFORE
            | libc::SYNC_FILE_RANGE_WRITE
            | libc::SYNC_FILE_RANGE_WAIT_AFTER
    } else {
        libc::SYNC_FILE_RANGE_WRITE
    };
    let (offset, length) = (span.start as i64, (span.end - span.start) as i64);
    if unsafe { libc::sync_file_range(file.as_raw_fd(), offset, length, flags) } == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

/// Copies `spans` to the same places in another file or drive. One drive is read
/// while the other is written, and only the last few chunks are ever still on
/// their way, so progress is what the drive holds and stopping takes effect at once.
pub fn transfer(
    from: &File,
    to: &File,
    spans: &[Range<u64>],
    stopped: &AtomicBool,
    report: impl Fn(Progress),
) -> Result<(), String> {
    let text = |error: io::Error| error.to_string();
    let started = Instant::now();
    let mut reported = Instant::now();
    let mut settled = 0;
    let mut underway: VecDeque<Range<u64>> = VecDeque::with_capacity(IN_FLIGHT + 1);
    report(Progress { copied: 0, rate: 0 });
    thread::scope(|scope| {
        let (filled, arriving) = sync_channel::<io::Result<(Range<u64>, Vec<u8>)>>(BUFFERS);
        let (emptied, empty) = sync_channel::<Vec<u8>>(BUFFERS);
        for _ in 0..BUFFERS {
            emptied
                .send(vec![0; CHUNK as usize])
                .map_err(|error| error.to_string())?;
        }
        scope.spawn(move || {
            for span in chunks(spans) {
                let Ok(mut buffer) = empty.recv() else {
                    return;
                };
                let length = (span.end - span.start) as usize;
                let read = from.read_exact_at(&mut buffer[..length], span.start);
                if filled.send(read.map(|()| (span, buffer))).is_err() {
                    return;
                }
            }
        });
        for arrived in arriving {
            if stopped.load(Ordering::Relaxed) {
                return Err(udisks::CANCELLED.to_owned());
            }
            let (span, buffer) = arrived.map_err(text)?;
            let length = (span.end - span.start) as usize;
            to.write_all_at(&buffer[..length], span.start)
                .map_err(text)?;
            let _ = emptied.send(buffer);
            write_out(to, &span, false).map_err(text)?;
            underway.push_back(span);
            if underway.len() > IN_FLIGHT
                && let Some(oldest) = underway.pop_front()
            {
                write_out(to, &oldest, true).map_err(text)?;
                settled += oldest.end - oldest.start;
            }
            if reported.elapsed() >= REPORT_EVERY {
                reported = Instant::now();
                report(Progress {
                    copied: settled,
                    rate: (settled as f64 / started.elapsed().as_secs_f64()) as u64,
                });
            }
        }
        to.sync_all().map_err(text)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_spans_are_copied_and_land_where_they_were() {
        let (from, to) = (tempfile::tempfile().unwrap(), tempfile::tempfile().unwrap());
        let size = 3 * CHUNK as usize + 512;
        let contents: Vec<u8> = (0..size).map(|byte| (byte / 3 % 251) as u8).collect();
        from.write_all_at(&contents, 0).unwrap();
        to.write_all_at(&vec![0xee; size], 0).unwrap();
        let spans = [512..1024, 4096..2 * CHUNK + 512, 3 * CHUNK..size as u64];

        transfer(&from, &to, &spans, &AtomicBool::new(false), |_| {}).unwrap();

        let mut copied = vec![0; size];
        to.read_exact_at(&mut copied, 0).unwrap();
        let wanted: Vec<u8> = (0..size)
            .map(|byte| {
                let within = spans.iter().any(|span| span.contains(&(byte as u64)));
                if within { contents[byte] } else { 0xee }
            })
            .collect();
        assert!(copied == wanted);
    }
}
