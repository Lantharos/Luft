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
/// The answer of someone who needs another key than the one they saved.
const ANOTHER: &[u8] = b"new-key";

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

/// Finds out what's next, and has them save a key first if they have none.
fn enroll(handle: &Handle, user: &str, personal: &mut Option<Secret>) -> Result<Preparation, Stop> {
    loop {
        let mut state = exchange(handle, Migration::Check(user.to_owned()));
        if matches!(state, Ok(Preparation::Personal)) {
            let key = match personal.take() {
                Some(key) => key,
                None => recovery::save(handle, "luft-migration")?,
            };
            state = exchange(handle, Migration::Enroll(user.to_owned(), digest(&key)));
            *personal = Some(key);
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

fn digest(key: &Secret) -> [u8; 32] {
    Sha256::digest(key.expose()).into()
}

fn forget(handle: &Handle, user: &str) -> Result<(), Stop> {
    while !matches!(
        exchange(handle, Migration::Forget(user.to_owned())),
        Ok(Preparation::Personal | Preparation::Ready)
    ) {
        retry(handle, FAILED)?;
    }
    Ok(())
}

/// Asks for the key they saved another time, or makes them a new one if they lost it.
fn confirm(handle: &Handle, user: &str) -> Result<Option<Secret>, Stop> {
    let mut question = "Your personal recovery key: ";
    for _ in 0..5 {
        let typed = Secret::new(ask(handle, question, false)?);
        if typed.expose() == ANOTHER {
            forget(handle, user)?;
            return Ok(None);
        }
        question = recovery::CHECK;
        if let luft_recovery_key::Reading::Key(words) = luft_recovery_key::read(typed.expose()) {
            let key = Secret::new(words);
            let known = Migration::Enroll(user.to_owned(), digest(&key));
            if !matches!(exchange(handle, known), Ok(Preparation::WrongKey)) {
                return Ok(Some(key));
            }
        }
    }
    Err(PAM_AUTH_ERR.into())
}

/// Shows them what they changed in the system that the new one decides itself.
fn left_out(handle: &Handle) -> Result<(), Stop> {
    match exchange(handle, Migration::Settings) {
        Ok(Preparation::LeftOut(files)) if !files.is_empty() => proceed(
            handle,
            &format!("luft-migration:settings:{}", files.join(",")),
        ),
        _ => Ok(()),
    }
}

/// Prepares the upgrade with whoever signs in. Nobody gets to the desktop
/// through here while nothing stands in its way.
fn upgrade(handle: &Handle, user: &str, administrator: bool) -> Stop {
    let restart = || ask(handle, "luft-migration:restart", true).map(drop);
    let prepare = || -> Result<(), Stop> {
        let mut known = None;
        let (personal, encrypted) = loop {
            let state = enroll(handle, user, &mut known)?;
            let screen = match state {
                Preparation::Ready => return restart(),
                Preparation::Waiting(missing) => {
                    format!("luft-migration:waiting:{}", missing.join(","))
                }
                _ if !administrator => "luft-migration:admin".to_owned(),
                state => match known.take() {
                    Some(key) => break (key, !matches!(state, Preparation::Unencrypted)),
                    None => {
                        known = confirm(handle, user)?;
                        continue;
                    }
                },
            };
            if ask_or_postpone(handle, &screen, true)? != ANOTHER {
                return Ok(());
            }
            known = None;
            forget(handle, user)?;
        };
        left_out(handle)?;
        proceed(
            handle,
            if encrypted {
                "luft-migration:prepare"
            } else {
                "luft-migration:encrypt"
            },
        )?;
        let mut disk = None;
        let mut question = "Disk recovery key: ";
        let mut wrong = 0;
        while wrong < 5 {
            if encrypted && disk.is_none() {
                disk = Some(Secret::new(ask_or_postpone(handle, question, false)?));
            }
            let request = Migration::Prepare {
                user: user.to_owned(),
                personal: personal.clone(),
                disk: disk.clone(),
            };
            let obstacle = match exchange(handle, request) {
                Ok(Preparation::Ready) => return restart(),
                Ok(Preparation::WrongKey) => {
                    question = "Check the disk recovery key: ";
                    disk = None;
                    wrong += 1;
                    continue;
                }
                Ok(Preparation::Power) => "luft-migration:power",
                Ok(Preparation::Offline) => "luft-migration:offline",
                Ok(Preparation::Space(gigabytes)) => &format!("luft-migration:space:{gigabytes}"),
                Ok(Preparation::Update) => "luft-migration:update",
                _ => FAILED,
            };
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
