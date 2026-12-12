//! What Windows needs of its memory, for the machines service to keep its
//! balloon at: committed and available memory each second, sent only when
//! they moved, and at once when Windows says it runs low.

use std::io::{self, Read};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;

use luft_machines::guest::{Frame, MemoryNeed};
use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::System::Memory::{
    CreateMemoryResourceNotification, LowMemoryResourceNotification,
    QueryMemoryResourceNotification,
};
use windows::Win32::System::ProcessStatus::{GetPerformanceInfo, PERFORMANCE_INFORMATION};
use windows::Win32::System::Threading::WaitForSingleObject;

use super::serve::Writer;

const EVERY_MS: u32 = 1000;
const WHILE_LOW: Duration = Duration::from_millis(250);
/// Changes smaller than this aren't worth a balloon step.
const STEP: u64 = 32 << 20;

struct Low(HANDLE);

impl Drop for Low {
    fn drop(&mut self) {
        // SAFETY: the handle came from CreateMemoryResourceNotification and
        // is closed only here.
        let _ = unsafe { CloseHandle(self.0) };
    }
}

impl Low {
    fn new() -> io::Result<Self> {
        // SAFETY: creates a handle this struct owns.
        Ok(Self(unsafe {
            CreateMemoryResourceNotification(LowMemoryResourceNotification)
        }?))
    }

    fn now(&self) -> bool {
        let mut low = false.into();
        // SAFETY: the handle is open and the state a plain BOOL.
        unsafe { QueryMemoryResourceNotification(self.0, &mut low) }.is_ok() && low.as_bool()
    }

    fn wait(&self) {
        // SAFETY: the handle is open for as long as self.
        unsafe { WaitForSingleObject(self.0, EVERY_MS) };
    }
}

fn need(low: &Low) -> io::Result<MemoryNeed> {
    let mut info = PERFORMANCE_INFORMATION {
        cb: size_of::<PERFORMANCE_INFORMATION>() as u32,
        ..Default::default()
    };
    // SAFETY: info is a plain struct of the size cb says.
    unsafe { GetPerformanceInfo(&mut info, info.cb) }?;
    let page = info.PageSize as u64;
    Ok(MemoryNeed {
        committed: info.CommitTotal as u64 * page,
        available: info.PhysicalAvailable as u64 * page,
        low: low.now(),
    })
}

fn moved(before: &MemoryNeed, now: &MemoryNeed) -> bool {
    before.low != now.low
        || before.committed.abs_diff(now.committed) >= STEP
        || before.available.abs_diff(now.available) >= STEP
}

/// Says what Windows needs until the caller hangs up.
pub fn report(mut reader: impl Read + Send + 'static, writer: &Writer) -> io::Result<()> {
    let low = Low::new()?;
    let gone = Arc::new(AtomicBool::new(false));
    {
        let gone = gone.clone();
        thread::spawn(move || {
            let mut rest = [0; 1];
            let _ = reader.read(&mut rest);
            gone.store(true, Ordering::Relaxed);
        });
    }
    let mut said: Option<MemoryNeed> = None;
    while !gone.load(Ordering::Relaxed) {
        let now = need(&low)?;
        if said.as_ref().is_none_or(|said| moved(said, &now)) {
            let mut line = serde_json::to_vec(&now).map_err(io::Error::other)?;
            line.push(b'\n');
            writer.send(Frame::Data, &line)?;
            said = Some(now);
        }
        if now.low {
            thread::sleep(WHILE_LOW);
        } else {
            low.wait();
        }
    }
    Ok(())
}
