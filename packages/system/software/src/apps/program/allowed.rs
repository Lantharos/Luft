use std::fs;
use std::io;
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::Path;

use rustix::fs::XattrFlags;

const MARK: &str = "user.com.lantharos.allowed";
const RUNNABLE: u32 = 0o111;

/// The file as it was when someone allowed it, so any change to it asks again.
fn state(path: &Path) -> io::Result<String> {
    let metadata = fs::metadata(path)?;
    Ok(format!(
        "{}:{}:{}.{}",
        metadata.ino(),
        metadata.size(),
        metadata.mtime(),
        metadata.mtime_nsec()
    ))
}

/// Whether someone allowed the program to run, and it hasn't changed since.
pub fn allowed(path: &Path) -> bool {
    let mut mark = [0u8; 128];
    let Ok(length) = rustix::fs::getxattr(path, MARK, &mut mark) else {
        return false;
    };
    let runnable = fs::metadata(path).is_ok_and(|metadata| metadata.mode() & 0o100 != 0);
    runnable && state(path).is_ok_and(|state| *state.as_bytes() == mark[..length])
}

/// Lets the program run, and remembers that someone allowed it. Drives that keep no
/// extended attributes, such as most USB sticks, ask again each time.
pub fn allow(path: &Path) -> io::Result<()> {
    let mode = fs::metadata(path)?.mode();
    if mode & 0o100 == 0 {
        fs::set_permissions(
            path,
            fs::Permissions::from_mode(mode | readable_runnable(mode)),
        )?;
    }
    let _ = rustix::fs::setxattr(path, MARK, state(path)?.as_bytes(), XattrFlags::empty());
    Ok(())
}

/// Stops the program from running until someone allows it again.
pub fn forbid(path: &Path) -> io::Result<()> {
    let mode = fs::metadata(path)?.mode();
    fs::set_permissions(path, fs::Permissions::from_mode(mode & !RUNNABLE))?;
    match rustix::fs::removexattr(path, MARK) {
        Err(rustix::io::Errno::NODATA) | Ok(()) => Ok(()),
        Err(error) => Err(error.into()),
    }
}

/// Run permission for whoever can read the file.
fn readable_runnable(mode: u32) -> u32 {
    (mode & 0o444) >> 2
}
