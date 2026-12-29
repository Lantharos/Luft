pub use crate::background::{dispatch, integrate_apps};
pub use crate::commands::files::program::run as run_program;
pub use crate::commands::updates::check_updates;
pub use crate::library::installed;
pub use crate::library::opening::Failure;
use crate::library::opening::{self, Opening};
pub use crate::operations::{Activity, Notice, Queue, bus::serve};
pub use crate::windows::{Installing, Launch};
pub use luft_sandbox::running;
use schelf_core::library::Source;

pub fn restart(id: &str, desktop: &str) -> Result<(), String> {
    luft_sandbox::quit(id)?;
    crate::library::launch_desktop(desktop, None)
}

pub async fn open(desktop: String, source: Source) -> Result<Option<Failure>, String> {
    opening::open(Opening {
        desktop,
        source,
        token: None,
    })
    .await
}
