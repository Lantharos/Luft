use std::ffi::{CStr, CString, c_int};
use std::mem::MaybeUninit;
use std::path::Path;

use luft_sign_in_wire::SETTLED;

use super::handle::Handle;
use super::{PAM_AUTH_ERR, PAM_IGNORE, storage};

fn mounted(folder: &CStr) -> bool {
    let mut info = MaybeUninit::<libc::statx>::zeroed();
    let asked = unsafe {
        libc::statx(
            libc::AT_FDCWD,
            folder.as_ptr(),
            0,
            libc::STATX_BASIC_STATS,
            info.as_mut_ptr(),
        )
    };
    asked == 0
        && unsafe { info.assume_init() }.stx_attributes & libc::STATX_ATTR_MOUNT_ROOT as u64 != 0
}

fn settled() -> bool {
    Path::new(SETTLED).exists()
}

fn account(handle: &Handle) -> Option<&libc::passwd> {
    let name = CString::new(handle.user()?).ok()?;
    storage::entry(handle, &name)
}

/// Whether someone's home is open, for the ways in that can't open it themselves.
pub(super) fn home(handle: &Handle) -> c_int {
    match storage::personal(handle) {
        Ok(Some(_)) => (),
        Ok(None) => return system(handle),
        Err(status) => return status,
    }
    if settled()
        && account(handle).is_some_and(|account| mounted(unsafe { CStr::from_ptr(account.pw_dir) }))
    {
        return PAM_IGNORE;
    }
    handle.tell(
        "Your files are locked. Sign in at the computer first.",
        true,
    );
    PAM_AUTH_ERR
}

/// Lets root and system accounts in once trustd has undone what someone with the drive could
/// have written into the account files.
pub(super) fn system(handle: &Handle) -> c_int {
    let locked = match storage::installed() {
        Ok(installed) => installed && !settled(),
        Err(status) => return status,
    };
    if !locked || account(handle).is_none() {
        return PAM_IGNORE;
    }
    handle.tell("Someone has to sign in at the computer first.", true);
    PAM_AUTH_ERR
}
