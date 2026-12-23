use std::ffi::{CString, c_char, c_int};
use std::io;
use std::os::unix::net::UnixStream;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::time::Duration;

use luft_sign_in_wire::{self as wire, Migration, Preparation, Secret};
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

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

fn exchange(request: Migration) -> io::Result<Preparation> {
    let mut socket = UnixStream::connect(wire::MIGRATION)?;
    socket.set_write_timeout(Some(Duration::from_secs(5)))?;
    socket.set_read_timeout(Some(Duration::from_secs(3600)))?;
    wire::write(&mut socket, &request).map_err(io::Error::other)?;
    drop(request);
    wire::read(&mut socket).map_err(io::Error::other)
}

fn enroll(handle: &Handle, user: &str) -> Option<Preparation> {
    let state = exchange(Migration::Check(user.to_owned())).ok()?;
    if !matches!(state, Preparation::Personal) {
        return Some(state);
    }
    let words = Zeroizing::new(luft_recovery_key::generate().ok()?);
    let question = Zeroizing::new(format!(
        "luft-migration:save:{}",
        std::str::from_utf8(&words).ok()?
    ));
    if handle.ask(&question, true)?.as_slice() != b"continue" {
        return None;
    }
    let mut prompt = "Confirm personal recovery key: ";
    for _ in 0..5 {
        let answer = Zeroizing::new(handle.ask(prompt, false)?);
        if let luft_recovery_key::Reading::Key(typed) = luft_recovery_key::read(&answer)
            && Zeroizing::new(typed) == words
        {
            return exchange(Migration::Enroll(
                user.to_owned(),
                Sha256::digest(&*words).into(),
            ))
            .ok();
        }
        prompt = "Check personal recovery key: ";
    }
    None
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
    let Some(state) = name.to_str().ok().and_then(|user| enroll(handle, user)) else {
        return PAM_CONV_ERR;
    };
    if !matches!(state, Preparation::Waiting | Preparation::Enrolled) {
        handle.ask("luft-migration:failed", true);
        return PAM_SERVICE_ERR;
    }
    if matches!(state, Preparation::Waiting) {
        handle.ask("luft-migration:waiting", true);
        return PAM_AUTH_ERR;
    }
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
        let issue = match exchange(Migration::Prepare(Secret::new(key))) {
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
