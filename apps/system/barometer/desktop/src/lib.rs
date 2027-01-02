mod gpu;
mod l10n;
mod monitor;
mod system;
mod tasks;

pub use l10n::L10N;
pub use monitor::{Moment, Monitor, Reading, Target, View};
pub use system::Devices;
pub use tasks::control::{Signal, open_app};
pub use tasks::details::{Details, read as details};

/// Lets this process keep a file open for everything it measures.
pub fn raise_file_limit() {
    let mut limit: libc::rlimit = unsafe { std::mem::zeroed() };
    if unsafe { libc::getrlimit(libc::RLIMIT_NOFILE, &mut limit) } == 0
        && limit.rlim_cur < limit.rlim_max
    {
        limit.rlim_cur = limit.rlim_max;
        unsafe { libc::setrlimit(libc::RLIMIT_NOFILE, &limit) };
    }
}
