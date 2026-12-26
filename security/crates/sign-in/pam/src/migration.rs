use std::ffi::{CString, c_char, c_int};
use std::io;
use std::os::unix::net::UnixStream;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::time::Duration;

use luft_sign_in_wire::{self as wire, Migration, Preparation, Secret};
use sha2::{Digest, Sha256};

use super::handle::{Handle, PamHandle};
use super::{
    Mode, PAM_AUTH_ERR, PAM_CONV_ERR, PAM_IGNORE, PAM_SERVICE_ERR, locked, mode, recovery, storage,
};

#[link(name = "pam")]
unsafe extern "C" {
    fn pam_modutil_user_in_group_nam_nam(
        handle: *mut PamHandle,
        name: *const c_char,
        group: *const c_char,
    ) -> c_int;
}

const FAILED: &str = "luft-migration:failed";

/// Why the upgrade stops.
enum Stop {
    /// Something stands in its way, and they sign in without it.
    Later,
    Denied(c_int),
}

impl From<c_int> for Stop {
    fn from(code: c_int) -> Self {
        Self::Denied(code)
    }
}

fn send(request: &Migration) -> io::Result<UnixStream> {
    let mut socket = UnixStream::connect(wire::MIGRATION)?;
    socket.set_write_timeout(Some(Duration::from_secs(5)))?;
    socket.set_read_timeout(Some(Duration::from_secs(3600)))?;
    wire::write(&mut socket, request).map_err(io::Error::other)?;
    Ok(socket)
}

/// Passes on how far the download is until the service has its answer.
fn exchange(handle: &Handle, request: Migration) -> io::Result<Preparation> {
    let mut socket = send(&request)?;
    drop(request);
    loop {
        match wire::read(&mut socket).map_err(io::Error::other)? {
            Preparation::Downloading(percent) => {
                if !handle.tell(&format!("luft-migration:progress:{percent}"), false) {
                    return Err(io::ErrorKind::ConnectionAborted.into());
                }
            }
            answer => return Ok(answer),
        }
    }
}

fn ask(handle: &Handle, question: &str, visible: bool) -> Result<Vec<u8>, Stop> {
    Ok(handle.ask(question, visible).ok_or(PAM_CONV_ERR)?)
}

fn proceed(handle: &Handle, screen: &str) -> Result<(), Stop> {
    if ask(handle, screen, true)? != b"continue" {
        return Err(PAM_CONV_ERR.into());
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
        return Err(PAM_CONV_ERR.into());
    }
    Ok(())
}

fn enroll(
    handle: &Handle,
    user: &str,
    confirmed: &mut Option<Secret>,
) -> Result<Preparation, Stop> {
    loop {
        let mut state = exchange(handle, Migration::Check(user.to_owned()));
        if matches!(state, Ok(Preparation::Personal)) {
            let key = match confirmed.take() {
                Some(key) => key,
                None => recovery::save(handle, "luft-migration")?,
            };
            let digest = Sha256::digest(key.expose()).into();
            *confirmed = Some(key);
            state = exchange(handle, Migration::Enroll(user.to_owned(), digest));
        }
        let obstacle = match state {
            Ok(
                state @ (Preparation::Waiting(_)
                | Preparation::Enrolled
                | Preparation::Unencrypted
                | Preparation::Ready),
            ) => return Ok(state),
            Ok(Preparation::OlderKey) => "luft-migration:older-key",
            Ok(Preparation::Unsupported) => "luft-migration:unsupported",
            _ => FAILED,
        };
        retry(handle, obstacle)?;
    }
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
        if let Preparation::Waiting(missing) = &state {
            let question = format!("luft-migration:waiting:{}", missing.join(","));
            return ask_or_postpone(handle, &question, true).map(drop);
        }
        if !administrator {
            return ask_or_postpone(handle, "luft-migration:admin", true).map(drop);
        }
        let (screen, prompt, again) = if matches!(state, Preparation::Unencrypted) {
            (
                "luft-migration:encrypt",
                "Your personal recovery key: ",
                recovery::CHECK,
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
            let obstacle = match exchange(handle, Migration::Prepare(user.to_owned(), key.clone()))
            {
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
    prepare().err().unwrap_or(Stop::Denied(PAM_AUTH_ERR))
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
        Stop::Denied(code) => code,
    }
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
