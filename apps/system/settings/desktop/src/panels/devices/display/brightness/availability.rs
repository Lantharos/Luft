use std::ffi::CString;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

use serde::Serialize;
use specta::Type;

const PROGRAM: &str = "ddcutil";

#[derive(Serialize, Clone, Copy, Type)]
#[serde(rename_all = "kebab-case")]
pub enum ExternalBrightness {
    Ready,
    MissingTool,
    NeedsRestart,
    NoAccess,
}

fn installed() -> bool {
    std::env::var_os("PATH").is_some_and(|paths| {
        std::env::split_paths(&paths).any(|directory| directory.join(PROGRAM).is_file())
    })
}

fn accessible(path: &Path) -> bool {
    CString::new(path.as_os_str().as_bytes())
        .is_ok_and(|path| unsafe { libc::access(path.as_ptr(), libc::R_OK | libc::W_OK) } == 0)
}

pub fn availability() -> ExternalBrightness {
    if !installed() {
        return ExternalBrightness::MissingTool;
    }
    let buses: Vec<_> = std::fs::read_dir("/dev")
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.file_name().as_bytes().starts_with(b"i2c-"))
        .map(|entry| entry.path())
        .collect();
    if buses.is_empty() {
        ExternalBrightness::NeedsRestart
    } else if buses.iter().any(|bus| accessible(bus)) {
        ExternalBrightness::Ready
    } else {
        ExternalBrightness::NoAccess
    }
}
