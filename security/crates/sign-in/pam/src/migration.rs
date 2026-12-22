use std::ffi::{CString, c_char, c_int};
use std::io;
use std::os::unix::net::UnixStream;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::time::Duration;

use luft_sign_in_wire::{self as wire, Preparation, Secret};

use super::handle::{Handle, PamHandle};
use super::{PAM_AUTH_ERR, PAM_CONV_ERR, PAM_IGNORE, PAM_SERVICE_ERR};

#[link(name = "pam")]
unsafe extern "C" {
    fn pam_modutil_user_in_group_nam_nam(
        handle: *mut PamHandle,
        name: *const c_char,
        group: *const c_char,
    ) -> c_int;
}

fn prepare(key: Secret) -> io::Result<Preparation> {
    let mut socket = UnixStream::connect(wire::MIGRATION)?;
    socket.set_write_timeout(Some(Duration::from_secs(5)))?;
    socket.set_read_timeout(Some(Duration::from_secs(3600)))?;
    wire::write(&mut socket, &key).map_err(io::Error::other)?;
    drop(key);
    wire::read(&mut socket).map_err(io::Error::other)
}

fn gate(handle: &Handle) -> c_int {
    match Path::new(wire::GATE).try_exists() {
        Ok(false) => return PAM_IGNORE,
        Err(_) => return PAM_SERVICE_ERR,
        Ok(true) => (),
    }
    let Some(name) = handle.user().and_then(|name| CString::new(name).ok()) else {
        return PAM_SERVICE_ERR;
    };
    if unsafe { pam_modutil_user_in_group_nam_nam(handle.0, name.as_ptr(), c"wheel".as_ptr()) } != 1
    {
        handle.ask("luft-migration:admin", true);
        return PAM_AUTH_ERR;
    }
    if handle.ask("luft-migration:prepare", true).as_deref() != Some(b"continue") {
        return PAM_CONV_ERR;
    }
    let mut question = "Disk recovery key: ";
    for _ in 0..5 {
        let Some(key) = handle.ask(question, false) else {
            return PAM_CONV_ERR;
        };
        let issue = match prepare(Secret::new(key)) {
            Ok(Preparation::Ready) => {
                handle.ask("luft-migration:restart", true);
                return PAM_AUTH_ERR;
            }
            Ok(Preparation::WrongKey) => {
                question = "Check the disk recovery key: ";
                continue;
            }
            Ok(Preparation::Power) => "luft-migration:power",
            _ => "luft-migration:failed",
        };
        if handle.ask(issue, true).as_deref() != Some(b"retry") {
            return PAM_CONV_ERR;
        }
        question = "Disk recovery key: ";
    }
    PAM_AUTH_ERR
}

#[unsafe(no_mangle)]
pub extern "C" fn pam_sm_acct_mgmt(
    pamh: *mut PamHandle,
    _: c_int,
    _: c_int,
    _: *const *const c_char,
) -> c_int {
    catch_unwind(AssertUnwindSafe(|| gate(&Handle(pamh)))).unwrap_or(PAM_SERVICE_ERR)
}
