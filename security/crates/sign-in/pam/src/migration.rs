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
use super::{Mode, PAM_AUTH_ERR, PAM_CONV_ERR, PAM_IGNORE, PAM_SERVICE_ERR, locked, mode, storage};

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

fn enroll(handle: &Handle, user: &str, confirmed: &mut Option<Secret>) -> Option<Preparation> {
    let state = exchange(Migration::Check(user.to_owned())).ok()?;
    if !matches!(state, Preparation::Personal) {
        return Some(state);
    }
    let key = save_personal_key(handle)?;
    let digest = Sha256::digest(key.expose()).into();
    *confirmed = Some(key);
    exchange(Migration::Enroll(user.to_owned(), digest)).ok()
}

pub(super) fn save_personal_key(handle: &Handle) -> Option<Secret> {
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
            return Some(Secret::new(words.to_vec()));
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
    let Ok(user) = name.to_str() else {
        return PAM_SERVICE_ERR;
    };
    let mut confirmed = None;
    let Some(state) = enroll(handle, user, &mut confirmed) else {
        return PAM_CONV_ERR;
    };
    if !matches!(
        state,
        Preparation::Waiting | Preparation::Enrolled | Preparation::Unencrypted
    ) {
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
    let plain = matches!(state, Preparation::Unencrypted);
    let (screen, prompt, retry) = if plain {
        (
            "luft-migration:encrypt",
            "Your personal recovery key: ",
            "Check personal recovery key: ",
        )
    } else {
        confirmed = None;
        (
            "luft-migration:prepare",
            "Disk recovery key: ",
            "Check the disk recovery key: ",
        )
    };
    if handle.ask(screen, true).as_deref() != Some(b"continue") {
        return PAM_CONV_ERR;
    }
    let mut question = prompt;
    for _ in 0..5 {
        let Some(key) = confirmed
            .take()
            .or_else(|| handle.ask(question, false).map(Secret::new))
        else {
            return PAM_CONV_ERR;
        };
        let issue = match exchange(Migration::Prepare(user.to_owned(), key)) {
            Ok(Preparation::Ready) => {
                handle.ask("luft-migration:restart", true);
                return PAM_AUTH_ERR;
            }
            Ok(Preparation::WrongKey) => {
                question = retry;
                continue;
            }
            Ok(Preparation::Power) => "luft-migration:power",
            _ => "luft-migration:failed",
        };
        if handle.ask(issue, true).as_deref() != Some(b"retry") {
            return PAM_CONV_ERR;
        }
        question = prompt;
    }
    PAM_AUTH_ERR
}

#[unsafe(no_mangle)]
pub extern "C" fn pam_sm_acct_mgmt(
    pamh: *mut PamHandle,
    _: c_int,
    argc: c_int,
    argv: *const *const c_char,
) -> c_int {
    let account = match mode(argc, argv) {
        Some(Mode::SignIn) => gate,
        Some(Mode::Storage) => storage::open,
        Some(Mode::Home) => locked::home,
        _ => return PAM_SERVICE_ERR,
    };
    catch_unwind(AssertUnwindSafe(|| account(&Handle(pamh)))).unwrap_or(PAM_SERVICE_ERR)
}
