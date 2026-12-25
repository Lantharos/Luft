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

const FAILED: &str = "luft-migration:failed";
const UPGRADE: &str = "luft-migration";
pub(super) const MANAGED: &str = "luft-managed";

/// Why the upgrade stops.
pub(super) enum Stop {
    /// Something stands in its way, and they sign in without it.
    Later,
    Closed,
    Refused,
}

fn send(request: &Migration) -> io::Result<UnixStream> {
    let mut socket = UnixStream::connect(wire::MIGRATION)?;
    socket.set_write_timeout(Some(Duration::from_secs(5)))?;
    socket.set_read_timeout(Some(Duration::from_secs(3600)))?;
    wire::write(&mut socket, request).map_err(io::Error::other)?;
    Ok(socket)
}

fn exchange(request: Migration) -> io::Result<Preparation> {
    let mut socket = send(&request)?;
    drop(request);
    wire::read(&mut socket).map_err(io::Error::other)
}

fn ask(handle: &Handle, question: &str, visible: bool) -> Result<Vec<u8>, Stop> {
    handle.ask(question, visible).ok_or(Stop::Closed)
}

fn proceed(handle: &Handle, screen: &str) -> Result<(), Stop> {
    if ask(handle, screen, true)? != b"continue" {
        return Err(Stop::Closed);
    }
    Ok(())
}

/// Asks where the upgrade can't go on, so signing in without it is allowed.
fn ask_or_postpone(handle: &Handle, question: &str, visible: bool) -> Result<Vec<u8>, Stop> {
    let answer = ask(handle, question, visible)?;
    if answer == b"later" {
        return Err(Stop::Later);
    }
    Ok(answer)
}

fn retry(handle: &Handle, obstacle: &str) -> Result<(), Stop> {
    if ask_or_postpone(handle, obstacle, true)? != b"retry" {
        return Err(Stop::Closed);
    }
    Ok(())
}

fn enroll(
    handle: &Handle,
    user: &str,
    confirmed: &mut Option<Secret>,
) -> Result<Preparation, Stop> {
    loop {
        let mut state = exchange(Migration::Check(user.to_owned()));
        if matches!(state, Ok(Preparation::Personal)) {
            let key = match confirmed.take() {
                Some(key) => key,
                None => save_personal_key(handle, UPGRADE)?,
            };
            let digest = Sha256::digest(key.expose()).into();
            *confirmed = Some(key);
            state = exchange(Migration::Enroll(user.to_owned(), digest));
        }
        if let Ok(
            state @ (Preparation::Waiting
            | Preparation::Enrolled
            | Preparation::Unencrypted
            | Preparation::Ready),
        ) = state
        {
            return Ok(state);
        }
        retry(handle, FAILED)?;
    }
}

pub(super) fn save_personal_key(handle: &Handle, purpose: &str) -> Result<Secret, Stop> {
    let words = Zeroizing::new(luft_recovery_key::generate().map_err(|_| Stop::Refused)?);
    let question = Zeroizing::new(format!(
        "{purpose}:save:{}",
        std::str::from_utf8(&words).map_err(|_| Stop::Refused)?
    ));
    proceed(handle, &question)?;
    let mut prompt = "Confirm personal recovery key: ";
    for _ in 0..5 {
        let answer = Zeroizing::new(ask(handle, prompt, false)?);
        if let luft_recovery_key::Reading::Key(typed) = luft_recovery_key::read(&answer)
            && Zeroizing::new(typed) == words
        {
            return Ok(Secret::new(words.to_vec()));
        }
        prompt = "Check personal recovery key: ";
    }
    Err(Stop::Refused)
}

/// Prepares the upgrade with whoever signs in. Nobody gets to the desktop
/// through here while nothing stands in its way.
fn upgrade(handle: &Handle, user: &str, administrator: bool) -> Stop {
    let restart = || ask(handle, "luft-migration:restart", true).map(drop);
    let prepare = || -> Result<(), Stop> {
        let mut confirmed = None;
        let state = enroll(handle, user, &mut confirmed)?;
        if matches!(state, Preparation::Ready) {
            return restart();
        }
        if matches!(state, Preparation::Waiting) {
            return ask_or_postpone(handle, "luft-migration:waiting", true).map(drop);
        }
        if !administrator {
            return ask_or_postpone(handle, "luft-migration:admin", true).map(drop);
        }
        let (screen, prompt, again) = if matches!(state, Preparation::Unencrypted) {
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
        proceed(handle, screen)?;
        let mut question = prompt;
        let mut wrong = 0;
        while wrong < 5 {
            let key = match confirmed.take() {
                Some(key) => key,
                None => Secret::new(ask_or_postpone(handle, question, false)?),
            };
            let obstacle = match exchange(Migration::Prepare(user.to_owned(), key.clone())) {
                Ok(Preparation::Ready) => return restart(),
                Ok(Preparation::WrongKey) => {
                    question = again;
                    wrong += 1;
                    continue;
                }
                Ok(Preparation::Power) => "luft-migration:power",
                Ok(Preparation::Offline) => "luft-migration:offline",
                Ok(Preparation::Space(gigabytes)) => &format!("luft-migration:space:{gigabytes}"),
                Ok(Preparation::Update) => "luft-migration:update",
                _ => FAILED,
            };
            confirmed = Some(key);
            retry(handle, obstacle)?;
        }
        Ok(())
    };
    prepare().err().unwrap_or(Stop::Refused)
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
    let administrator =
        unsafe { pam_modutil_user_in_group_nam_nam(handle.0, name.as_ptr(), c"wheel".as_ptr()) }
            == 1;
    match upgrade(handle, user, administrator) {
        Stop::Later => {
            let _ = send(&Migration::Later);
            PAM_IGNORE
        }
        Stop::Closed => PAM_CONV_ERR,
        Stop::Refused => PAM_AUTH_ERR,
    }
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
