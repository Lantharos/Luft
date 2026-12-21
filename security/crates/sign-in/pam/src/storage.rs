use std::ffi::{CStr, CString, c_char, c_int, c_void};
use std::fs::{self, File};
use std::io;
use std::os::unix::net::UnixStream;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::ptr;
use std::time::Duration;

use luft_sign_in_wire::{self as wire, Admission, Secret, Session};

use super::handle::{Handle, PamHandle, pam_get_data, pam_set_data};
use super::{PAM_IGNORE, PAM_SERVICE_ERR, PAM_SUCCESS};

const PAM_AUTHTOK: c_int = 6;
const PAM_SESSION_ERR: c_int = 14;
const STORAGE: &CStr = c"luft-login-storage";

unsafe extern "C" {
    fn pam_get_item(pamh: *const PamHandle, kind: c_int, value: *mut *const c_void) -> c_int;
    fn pam_modutil_getpwnam(pamh: *mut PamHandle, user: *const c_char) -> *const libc::passwd;
}

fn exchange(message: Session) -> io::Result<Admission> {
    let mut socket = UnixStream::connect(wire::STORAGE)?;
    socket.set_read_timeout(Some(Duration::from_secs(180)))?;
    wire::write(&mut socket, &message).map_err(io::Error::other)?;
    drop(message);
    wire::read(&mut socket).map_err(io::Error::other)
}

fn request(message: Session) -> io::Result<()> {
    if exchange(message)? != Admission::Ready {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

fn active_displays() -> Vec<File> {
    let mut cards = std::collections::BTreeSet::new();
    let Ok(devices) = fs::read_dir("/sys/class/drm") else {
        return Vec::new();
    };
    for entry in devices.flatten() {
        let name = entry.file_name();
        if let Some((card, _)) = name.to_string_lossy().split_once('-')
            && card.starts_with("card")
            && fs::read_to_string(entry.path().join("enabled")).is_ok_and(|v| v.trim() == "enabled")
        {
            cards.insert(card.to_owned());
        }
    }
    cards
        .into_iter()
        .filter_map(|card| {
            let nodes = fs::read_dir(format!("/sys/class/drm/{card}/device/drm")).ok()?;
            let render = nodes
                .flatten()
                .find(|node| node.file_name().as_encoded_bytes().starts_with(b"renderD"))?;
            File::open(Path::new("/dev/dri").join(render.file_name())).ok()
        })
        .collect()
}

struct Login {
    user: String,
    uid: u32,
    authenticator: Option<String>,
    credential: Option<Secret>,
    recovery: Option<Secret>,
    lease: Option<File>,
    displays: Vec<File>,
}

impl Login {
    fn open(&mut self) -> io::Result<()> {
        let credential = self.credential.take().ok_or(io::ErrorKind::InvalidInput)?;
        let lease = File::create(wire::lease(self.uid))?;
        lease.lock_shared()?;
        request(Session::Open {
            uid: self.uid,
            user: self.user.clone(),
            authenticator: self.authenticator.take(),
            credential,
            recovery: self.recovery.take(),
        })?;
        self.lease = Some(lease);
        Ok(())
    }

    fn close(&mut self) -> io::Result<()> {
        self.displays.clear();
        if self.lease.take().is_some() {
            request(Session::Close { uid: self.uid })?;
        }
        Ok(())
    }
}

extern "C" fn cleanup(_: *mut PamHandle, data: *mut c_void, _: c_int) {
    let mut login = unsafe { Box::from_raw(data.cast::<Login>()) };
    let _ = login.close();
}

fn enabled(handle: &Handle) -> Result<Option<String>, c_int> {
    if !Path::new("/sysroot/luft-accounts")
        .try_exists()
        .map_err(|_| PAM_SERVICE_ERR)?
    {
        return Ok(None);
    }
    let user = handle.user().ok_or(PAM_SERVICE_ERR)?;
    Ok((user != "greetd").then_some(user))
}

const RECOVERY: &CStr = c"luft-startup-recovery";

extern "C" fn discard(_: *mut PamHandle, data: *mut c_void, _: c_int) {
    drop(unsafe { Box::from_raw(data.cast::<Option<Secret>>()) });
}

fn take_recovery(handle: &Handle) -> Option<Secret> {
    let mut data = ptr::null();
    if unsafe { pam_get_data(handle.0, RECOVERY.as_ptr(), &raw mut data) } != PAM_SUCCESS
        || data.is_null()
    {
        return None;
    }
    unsafe { &mut *data.cast_mut().cast::<Option<Secret>>() }.take()
}

pub(super) fn startup(handle: &Handle) -> c_int {
    let user = match enabled(handle) {
        Ok(Some(user)) => user,
        Ok(None) => return PAM_IGNORE,
        Err(status) => return status,
    };
    let activation = match exchange(Session::Startup {
        user: user.clone(),
        recovery: None,
    }) {
        Ok(Admission::Ready) => return PAM_IGNORE,
        Ok(Admission::Machine) => false,
        Ok(Admission::Activate) => true,
        _ => return PAM_SERVICE_ERR,
    };
    handle.tell(
        if activation {
            "Finish setting up your encrypted home"
        } else {
            "Startup could not be verified"
        },
        false,
    );
    let Some(words) = handle.ask(super::RECOVERY_KEY, false) else {
        return super::PAM_CONV_ERR;
    };
    let key = Secret::new(words);
    match exchange(Session::Startup {
        user,
        recovery: Some(key.clone()),
    }) {
        Ok(Admission::Ready) => (),
        Err(_) => return PAM_SERVICE_ERR,
        Ok(_) => {
            handle.tell(
                if activation {
                    "That isn't your personal recovery key"
                } else {
                    super::WRONG_RECOVERY_KEY
                },
                true,
            );
            return super::PAM_AUTH_ERR;
        }
    }
    let data = Box::into_raw(Box::new(Some(key)));
    if unsafe { pam_set_data(handle.0, RECOVERY.as_ptr(), data.cast(), Some(discard)) }
        != PAM_SUCCESS
    {
        drop(unsafe { Box::from_raw(data) });
        return PAM_SERVICE_ERR;
    }
    handle.tell("Enter your account password", false);
    PAM_SUCCESS
}

pub(super) fn remember(handle: &Handle) -> c_int {
    let user = match enabled(handle) {
        Ok(Some(user)) => user,
        Ok(None) => return PAM_IGNORE,
        Err(status) => return status,
    };
    let Ok(name) = CString::new(user.as_str()) else {
        return PAM_SERVICE_ERR;
    };
    let Some(entry) = (unsafe { pam_modutil_getpwnam(handle.0, name.as_ptr()).as_ref() }) else {
        return PAM_SERVICE_ERR;
    };
    let mut item = ptr::null();
    if unsafe { pam_get_item(handle.0, PAM_AUTHTOK, &raw mut item) } != PAM_SUCCESS {
        return PAM_SERVICE_ERR;
    }
    let password = if item.is_null() {
        Secret::default()
    } else {
        Secret::copy_of(unsafe { CStr::from_ptr(item.cast()) }.to_bytes())
    };
    if password
        .expose()
        .iter()
        .any(|byte| matches!(byte, b'\r' | b'\n'))
    {
        return PAM_SERVICE_ERR;
    }
    let (authenticator, credential) = match handle.verified_token() {
        Some(token) => (Some(token.id), token.secret),
        None => (None, password),
    };
    let login = Box::into_raw(Box::new(Login {
        user,
        uid: entry.pw_uid,
        authenticator,
        credential: Some(credential),
        recovery: take_recovery(handle),
        lease: None,
        displays: active_displays(),
    }));
    let status = unsafe { pam_set_data(handle.0, STORAGE.as_ptr(), login.cast(), Some(cleanup)) };
    if status != PAM_SUCCESS {
        drop(unsafe { Box::from_raw(login) });
        return status;
    }
    PAM_IGNORE
}

fn session(handle: &Handle, opening: bool) -> c_int {
    let mut data = ptr::null();
    let status = unsafe { pam_get_data(handle.0, STORAGE.as_ptr(), &raw mut data) };
    if status != PAM_SUCCESS || data.is_null() {
        return match enabled(handle) {
            Ok(None) => PAM_IGNORE,
            _ => PAM_SESSION_ERR,
        };
    }
    let login = unsafe { &mut *data.cast_mut().cast::<Login>() };
    let result = if opening {
        if handle.user().as_deref() != Some(&login.user) {
            return PAM_SESSION_ERR;
        }
        login.open()
    } else {
        login.close()
    };
    match result {
        Ok(()) => PAM_SUCCESS,
        Err(error) => {
            eprintln!("pam_luft_sign_in: {error}");
            PAM_SESSION_ERR
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn pam_sm_open_session(
    pamh: *mut PamHandle,
    _: c_int,
    _: c_int,
    _: *const *const c_char,
) -> c_int {
    catch_unwind(AssertUnwindSafe(|| session(&Handle(pamh), true))).unwrap_or(PAM_SESSION_ERR)
}

#[unsafe(no_mangle)]
pub extern "C" fn pam_sm_close_session(
    pamh: *mut PamHandle,
    _: c_int,
    _: c_int,
    _: *const *const c_char,
) -> c_int {
    catch_unwind(AssertUnwindSafe(|| session(&Handle(pamh), false))).unwrap_or(PAM_SESSION_ERR)
}
