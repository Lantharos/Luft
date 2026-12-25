use std::ffi::OsStr;
use std::ffi::{CStr, CString, c_char, c_int, c_void};
use std::fs::{self, DirBuilder, File, OpenOptions};
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt, PermissionsExt};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::ptr;

use luft_sign_in_wire::{self as wire, Admission, Secret, Session, exchange};

use super::handle::{Cleanup, Handle, PamHandle, pam_get_data, pam_set_data};
use super::{PAM_IGNORE, PAM_SERVICE_ERR, PAM_SUCCESS};

const PAM_SERVICE: c_int = 1;
const PAM_RHOST: c_int = 4;
const PAM_AUTHTOK: c_int = 6;
const PAM_SESSION_ERR: c_int = 14;
const STORAGE: &CStr = c"luft-login-storage";

unsafe extern "C" {
    fn pam_get_authtok(
        pamh: *mut PamHandle,
        kind: c_int,
        token: *mut *const c_char,
        prompt: *const c_char,
    ) -> c_int;
    fn pam_get_item(pamh: *const PamHandle, kind: c_int, value: *mut *const c_void) -> c_int;
    fn pam_set_item(pamh: *mut PamHandle, kind: c_int, value: *const c_void) -> c_int;
    fn pam_modutil_getpwnam(pamh: *mut PamHandle, user: *const c_char) -> *const libc::passwd;
}

fn request(message: Session) -> io::Result<()> {
    match exchange(message)? {
        Admission::Ready => Ok(()),
        Admission::Failed(reason) => Err(io::Error::other(reason)),
        _ => Err(io::ErrorKind::PermissionDenied.into()),
    }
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
    derived: Option<Secret>,
    recovery: Option<Secret>,
    unlocked: bool,
    lease: Option<File>,
    displays: Vec<File>,
}

impl Login {
    fn open(&mut self) -> io::Result<()> {
        let credential = self.credential.take().ok_or(io::ErrorKind::InvalidInput)?;
        DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(wire::LEASES)?;
        fs::set_permissions(wire::LEASES, fs::Permissions::from_mode(0o700))?;
        let lease = OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .custom_flags(libc::O_NOFOLLOW)
            .open(wire::lease(self.uid))?;
        lease.lock_shared()?;
        request(Session::Open {
            uid: self.uid,
            user: self.user.clone(),
            authenticator: self.authenticator.take(),
            credential,
            derived: self.derived.take(),
            recovery: self.recovery.take(),
        })?;
        self.displays = active_displays();
        self.lease = Some(lease);
        Ok(())
    }

    fn close(&mut self) -> io::Result<()> {
        self.displays.clear();
        if self.lease.take().is_some() {
            request(Session::Close { uid: self.uid })?;
        } else if self.unlocked {
            request(Session::Release)?;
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
    let name = CString::new(user.as_str()).map_err(|_| PAM_SERVICE_ERR)?;
    let system = entry(handle, &name).is_some_and(|entry| (1..1000).contains(&entry.pw_uid));
    Ok((!system).then_some(user))
}

fn entry<'a>(handle: &'a Handle, name: &CStr) -> Option<&'a libc::passwd> {
    unsafe { pam_modutil_getpwnam(handle.0, name.as_ptr()).as_ref() }
}

const MANAGED: &CStr = c"luft-managed-encryption";
const DERIVED: &CStr = c"luft-password-seed";
pub(super) const AUTHENTICATED: &CStr = c"luft-password-authenticated";
const RECOVERY: &CStr = c"luft-startup-recovery";

pub(super) fn has_recovery(handle: &Handle) -> bool {
    handle.has_data(RECOVERY) || handle.has_data(MANAGED)
}

extern "C" fn discard(_: *mut PamHandle, data: *mut c_void, _: c_int) {
    drop(unsafe { Box::from_raw(data.cast::<Option<Secret>>()) });
}

extern "C" fn release(_: *mut PamHandle, data: *mut c_void, _: c_int) {
    if unsafe { Box::from_raw(data.cast::<Option<Secret>>()) }.is_some() {
        let _ = request(Session::Release);
    }
}

fn take(handle: &Handle, name: &CStr) -> Option<Secret> {
    let mut data = ptr::null();
    if unsafe { pam_get_data(handle.0, name.as_ptr(), &raw mut data) } != PAM_SUCCESS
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
        Ok(Admission::Managed) => {
            return if handle.mark(MANAGED) {
                PAM_SUCCESS
            } else {
                PAM_SERVICE_ERR
            };
        }
        Ok(Admission::Machine) => false,
        Ok(Admission::Activate) => true,
        _ => return failed(handle),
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
        Err(_) => return failed(handle),
        Ok(_) => {
            handle.tell("That isn't your personal recovery key", true);
            return super::PAM_AUTH_ERR;
        }
    }
    stash(handle, RECOVERY, key, discard)
}

fn stash(handle: &Handle, name: &CStr, key: Secret, forget: Cleanup) -> c_int {
    let data = Box::into_raw(Box::new(Some(key)));
    if unsafe { pam_set_data(handle.0, name.as_ptr(), data.cast(), Some(forget)) } != PAM_SUCCESS {
        drop(unsafe { Box::from_raw(data) });
        return PAM_SERVICE_ERR;
    }
    PAM_SUCCESS
}

fn personal(handle: &Handle) -> Result<Option<String>, c_int> {
    let Some(user) = enabled(handle)? else {
        return Ok(None);
    };
    let name = CString::new(user.as_str()).map_err(|_| PAM_SERVICE_ERR)?;
    let Some(entry) = entry(handle, &name) else {
        return Ok(None);
    };
    Ok((entry.pw_uid >= 1000 && entry.pw_uid != 65534).then_some(user))
}

fn remote(handle: &Handle) -> bool {
    let mut host = ptr::null();
    let status = unsafe { pam_get_item(handle.0, PAM_RHOST, &raw mut host) };
    status == PAM_SUCCESS && !host.is_null() && !unsafe { CStr::from_ptr(host.cast()) }.is_empty()
}

pub(super) fn home(handle: &Handle) -> c_int {
    let user = match personal(handle) {
        Ok(Some(user)) => user,
        Ok(None) => return PAM_IGNORE,
        Err(status) => return status,
    };
    let owned = CString::new(user)
        .ok()
        .and_then(|name| entry(handle, &name))
        .is_some_and(|entry| {
            let folder = OsStr::from_bytes(unsafe { CStr::from_ptr(entry.pw_dir) }.to_bytes());
            fs::metadata(folder).is_ok_and(|info| info.uid() == entry.pw_uid)
        });
    if owned {
        return PAM_IGNORE;
    }
    handle.tell(
        "Your files are locked. Sign in at the computer first.",
        true,
    );
    super::PAM_AUTH_ERR
}

fn failed(handle: &Handle) -> c_int {
    handle.tell("Something went wrong. Try again.", true);
    PAM_SERVICE_ERR
}

fn typed(handle: &Handle) -> Result<Secret, c_int> {
    let mut token = ptr::null();
    let status = unsafe { pam_get_authtok(handle.0, PAM_AUTHTOK, &raw mut token, ptr::null()) };
    if status != PAM_SUCCESS {
        return Err(status);
    }
    if token.is_null() {
        return Err(super::PAM_AUTH_ERR);
    }
    Ok(Secret::copy_of(unsafe { CStr::from_ptr(token) }.to_bytes()))
}

fn changes_password(handle: &Handle) -> bool {
    let mut service = ptr::null();
    let status = unsafe { pam_get_item(handle.0, PAM_SERVICE, &raw mut service) };
    status == PAM_SUCCESS
        && !service.is_null()
        && unsafe { CStr::from_ptr(service.cast()) } == c"luft-password"
}

fn delayed(handle: &Handle, seconds: u64) {
    if changes_password(handle) {
        handle.export(wire::DELAY, seconds);
    }
    let unit = if seconds == 1 { "second" } else { "seconds" };
    handle.tell(&format!("Try again in {seconds} {unit}"), true);
}

/// Checks the password. Someone who had to type their recovery key first gets a few tries with it.
pub(super) fn local(handle: &Handle) -> c_int {
    let user = match personal(handle) {
        Ok(Some(user)) => user,
        Ok(None) => return PAM_IGNORE,
        Err(status) => return status,
    };
    let recovery = take(handle, RECOVERY);
    let mut left = if recovery.is_some() { 5 } else { 1 };
    let derived = loop {
        let password = match typed(handle) {
            Ok(password) => password,
            Err(status) => return status,
        };
        left -= 1;
        match exchange(Session::Password {
            user: user.clone(),
            password,
            recovery: recovery.clone(),
            remote: remote(handle),
        }) {
            Ok(Admission::Derived(seed)) => break Some(seed),
            Ok(Admission::Ready) => break None,
            Ok(Admission::Wait(seconds)) => delayed(handle, seconds),
            Ok(_) if left > 0 => handle.tell("That isn't your password", true),
            Ok(_) => (),
            Err(_) => return failed(handle),
        }
        if left == 0 || unsafe { pam_set_item(handle.0, PAM_AUTHTOK, ptr::null()) } != PAM_SUCCESS {
            return super::PAM_AUTH_ERR;
        }
    };
    let kept: [(_, _, Cleanup); 2] = [(RECOVERY, recovery, discard), (DERIVED, derived, release)];
    for (name, secret, forget) in kept {
        if let Some(secret) = secret
            && stash(handle, name, secret, forget) != PAM_SUCCESS
        {
            return PAM_SERVICE_ERR;
        }
    }
    if handle.mark(AUTHENTICATED) {
        PAM_SUCCESS
    } else {
        PAM_SERVICE_ERR
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn pam_sm_chauthtok(
    pamh: *mut PamHandle,
    _: c_int,
    _: c_int,
    _: *const *const c_char,
) -> c_int {
    catch_unwind(AssertUnwindSafe(|| {
        let handle = Handle(pamh);
        match personal(&handle) {
            Ok(None) => PAM_IGNORE,
            Err(status) => status,
            Ok(Some(_)) => {
                if handle.has_data(AUTHENTICATED) && changes_password(&handle) {
                    PAM_SUCCESS
                } else {
                    if !changes_password(&handle) {
                        handle.tell("Change your password in Settings", true);
                    }
                    super::PAM_AUTH_ERR
                }
            }
        }
    }))
    .unwrap_or(PAM_SERVICE_ERR)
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
    let Some(entry) = entry(handle, &name) else {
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
        None if handle.has_data(super::FINGERPRINT_VERIFIED) => {
            (Some(super::FINGERPRINT.to_owned()), Secret::default())
        }
        None => (None, password),
    };
    let derived = take(handle, DERIVED);
    let recovery = if handle.has_data(MANAGED) {
        if authenticator.is_some() || !handle.has_data(AUTHENTICATED) {
            return super::PAM_AUTH_ERR;
        }
        match super::managed::apply(handle, &user, &credential, derived.as_ref()) {
            Ok(key) => key,
            Err(status) => {
                if derived.is_some() {
                    let _ = request(Session::Release);
                }
                return status;
            }
        }
    } else {
        take(handle, RECOVERY)
    };
    let login = Box::into_raw(Box::new(Login {
        user,
        uid: entry.pw_uid,
        authenticator,
        credential: Some(credential),
        unlocked: derived.is_some(),
        derived,
        recovery,
        lease: None,
        displays: Vec::new(),
    }));
    let status = unsafe { pam_set_data(handle.0, STORAGE.as_ptr(), login.cast(), Some(cleanup)) };
    if status != PAM_SUCCESS {
        drop(unsafe { Box::from_raw(login) });
        return status;
    }
    PAM_IGNORE
}

fn with_login(handle: &Handle, action: impl FnOnce(&mut Login) -> c_int) -> c_int {
    let mut data = ptr::null();
    let status = unsafe { pam_get_data(handle.0, STORAGE.as_ptr(), &raw mut data) };
    if status != PAM_SUCCESS || data.is_null() {
        return match enabled(handle) {
            Ok(None) => PAM_IGNORE,
            _ => PAM_SESSION_ERR,
        };
    }
    let login = unsafe { &mut *data.cast_mut().cast::<Login>() };
    if handle.user().as_deref() != Some(&login.user) {
        return PAM_SESSION_ERR;
    }
    action(login)
}

pub(super) fn open(handle: &Handle) -> c_int {
    with_login(handle, |login| match login.open() {
        Ok(()) => PAM_SUCCESS,
        Err(error) => {
            eprintln!("pam_luft_sign_in: {error}");
            handle.tell(&format!("Your files couldn't be opened: {error}"), true);
            super::PAM_AUTH_ERR
        }
    })
}

fn opened(login: &mut Login) -> c_int {
    if login.lease.is_some() {
        PAM_SUCCESS
    } else {
        PAM_SESSION_ERR
    }
}

fn close(login: &mut Login) -> c_int {
    match login.close() {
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
    catch_unwind(AssertUnwindSafe(|| with_login(&Handle(pamh), opened))).unwrap_or(PAM_SESSION_ERR)
}

#[unsafe(no_mangle)]
pub extern "C" fn pam_sm_close_session(
    pamh: *mut PamHandle,
    _: c_int,
    _: c_int,
    _: *const *const c_char,
) -> c_int {
    catch_unwind(AssertUnwindSafe(|| with_login(&Handle(pamh), close))).unwrap_or(PAM_SESSION_ERR)
}
