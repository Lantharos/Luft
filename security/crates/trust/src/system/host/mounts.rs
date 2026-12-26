use std::ffi::CString;
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

use anyhow::{Context, Result};

/// Whether programs in what's mounted at `target` may run with the rights of whoever owns them.
pub fn allow_set_user_id(target: &Path, allowed: bool) -> Result<()> {
    let path = CString::new(target.as_os_str().as_bytes())?;
    let (attr_set, attr_clr) = if allowed {
        (0, libc::MOUNT_ATTR_NOSUID)
    } else {
        (libc::MOUNT_ATTR_NOSUID, 0)
    };
    let change = libc::mount_attr {
        attr_set,
        attr_clr,
        propagation: 0,
        userns_fd: 0,
    };
    let status = unsafe {
        libc::syscall(
            libc::SYS_mount_setattr,
            libc::AT_FDCWD,
            path.as_ptr(),
            0,
            &raw const change,
            size_of_val(&change),
        )
    };
    if status != 0 {
        return Err(io::Error::last_os_error())
            .with_context(|| format!("Could not change how {} is mounted", target.display()));
    }
    Ok(())
}
