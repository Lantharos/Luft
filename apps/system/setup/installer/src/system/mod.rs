pub mod accounts;
pub mod command;
pub mod files;
pub mod greetd;
pub mod mount;

use std::ffi::CString;
use std::future::Future;
use std::mem::MaybeUninit;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

use tokio::runtime::Handle;

use command::Tool;

/// Waits for `future` on the service's runtime, from an install job's blocking thread.
pub fn wait<F: Future>(future: F) -> F::Output {
    Handle::current().block_on(future)
}

fn measure(path: &Path) -> Option<libc::statvfs> {
    let path = CString::new(path.as_os_str().as_bytes()).ok()?;
    let mut stat = MaybeUninit::<libc::statvfs>::uninit();
    if unsafe { libc::statvfs(path.as_ptr(), stat.as_mut_ptr()) } != 0 {
        return None;
    }
    Some(unsafe { stat.assume_init() })
}

pub fn used_space(path: &Path) -> Option<u64> {
    measure(path).map(|stat| (stat.f_blocks - stat.f_bfree) * stat.f_frsize)
}

pub fn free_space(path: &Path) -> Option<u64> {
    measure(path).map(|stat| stat.f_bavail * stat.f_frsize)
}

pub fn size_of(folder: &Path) -> u64 {
    Tool::new("du")
        .args(["--summarize", "--one-file-system", "--bytes"])
        .arg(folder)
        .output()
        .ok()
        .and_then(|text| text.split_whitespace().next()?.parse().ok())
        .unwrap_or(0)
}
