mod handle;
mod managed;
mod migration;
mod recovery;
mod service;
mod storage;

use std::ffi::{CStr, c_char, c_int};
use std::panic::{AssertUnwindSafe, catch_unwind};

use handle::{Handle, PamHandle};
use luft_sign_in_wire::{Notice, Problem, Question, Reply, Request, Way};

const PAM_SUCCESS: c_int = 0;
const PAM_SERVICE_ERR: c_int = 3;
const PAM_AUTH_ERR: c_int = 7;
const PAM_USER_UNKNOWN: c_int = 10;
const PAM_CONV_ERR: c_int = 19;
const PAM_IGNORE: c_int = 25;

const METHOD: &CStr = c"luft-sign-in-method";
const VERIFIED: &CStr = c"luft-sign-in-verified";
const FINGERPRINT_VERIFIED: &CStr = c"luft-fingerprint-verified";
const FINGERPRINT_CHOSEN: &CStr = c"luft-sign-in-fingerprint-chosen";

const KEY_PIN: &str = "Security key PIN: ";
const CARD_PIN: &str = "Smart card PIN: ";
const RECOVERY_KEY: &str = "Recovery key: ";
const PLUG_IN_KEY: &str = "Plug in your security key";
const TOUCH_KEY: &str = "Touch your security key";
const INSERT_CARD: &str = "Insert your smart card";
const PASSWORD_BACK: &str = "Password sign-in is back on";
const PASSWORD_OFF: &str = "Password sign-in is turned off";
const WRONG_PIN: &str = "Wrong PIN";
const BLOCKED: &str = "The PIN is blocked";
const NOT_ENROLLED: &str = "This isn't set up for this account";
const WRONG_RECOVERY_KEY: &str = "That isn't this computer's recovery key";
const NOT_HERE: &str = "Security keys and smart cards only work at the computer itself";
const FINGERPRINT: &str = "fingerprint";

#[derive(Clone, Copy, PartialEq, Eq)]
enum Mode {
    SignIn,
    Startup,
    Local,
    Storage,
    Home,
    Verified,
    Password { confirming: bool },
    Fingerprint { confirming: bool },
    Way(Way),
    Confirm,
    ConfirmPlugged,
    UnlessFingerprint,
}

fn mode(argc: c_int, argv: *const *const c_char) -> Option<Mode> {
    let arguments: Vec<&CStr> = (0..usize::try_from(argc).ok()?)
        .map(|index| unsafe { CStr::from_ptr(*argv.add(index)) })
        .collect();
    Some(match arguments.as_slice() {
        [] => Mode::SignIn,
        [argument] => method(argument.to_bytes())?,
        _ => return None,
    })
}

fn method(name: &[u8]) -> Option<Mode> {
    Some(match name {
        b"local" => Mode::Local,
        b"storage" => Mode::Storage,
        b"home" => Mode::Home,
        b"startup" => Mode::Startup,
        b"password" => Mode::Password { confirming: false },
        b"confirm-password" => Mode::Password { confirming: true },
        b"fingerprint" => Mode::Fingerprint { confirming: false },
        b"confirm-fingerprint" => Mode::Fingerprint { confirming: true },
        b"verified" => Mode::Verified,
        b"security-key" => Mode::Way(Way::SecurityKey),
        b"smart-card" => Mode::Way(Way::SmartCard),
        b"recovery-key" => Mode::Way(Way::RecoveryKey),
        b"confirm" => Mode::Confirm,
        b"confirm-plugged" => Mode::ConfirmPlugged,
        b"unless-fingerprint" => Mode::UnlessFingerprint,
        _ => return None,
    })
}

fn confirming_way(name: &str) -> Option<Way> {
    match name {
        "security-key" => Some(Way::SecurityKey),
        "smart-card" => Some(Way::SmartCard),
        _ => None,
    }
}

fn question(question: Question) -> (&'static str, bool) {
    match question {
        Question::KeyPin => (KEY_PIN, false),
        Question::CardPin => (CARD_PIN, false),
        Question::RecoveryKey => (RECOVERY_KEY, false),
    }
}

fn notice(notice: Notice) -> &'static str {
    match notice {
        Notice::PlugInKey => PLUG_IN_KEY,
        Notice::TouchKey => TOUCH_KEY,
        Notice::InsertCard => INSERT_CARD,
    }
}

fn explain(handle: &Handle, problem: &Problem) {
    let text = match problem {
        Problem::WrongPin { .. } => WRONG_PIN,
        Problem::Blocked => BLOCKED,
        Problem::NothingEnrolled | Problem::NotEnrolledHere => NOT_ENROLLED,
        Problem::WrongRecoveryKey if std::path::Path::new("/sysroot/luft-accounts").exists() => {
            "That isn't your personal recovery key"
        }
        Problem::WrongRecoveryKey => WRONG_RECOVERY_KEY,
        Problem::NotHere => NOT_HERE,
        Problem::TimedOut => return,
        Problem::Failed(reason) if reason == "Password sign-in is disabled by policy" => reason,
        Problem::Failed(reason) => {
            eprintln!("pam_luft_sign_in: {reason}");
            return;
        }
    };
    handle.tell(text, true);
}

fn converse(handle: &Handle, request: &Request) -> Option<Reply> {
    service::converse(request, handle.has_data(METHOD), |reply| match reply {
        Reply::Ask(asked) => {
            let (text, visible) = question(*asked);
            handle.ask(text, visible)
        }
        Reply::Tell(told) => handle.tell(notice(*told), false).then(Vec::new),
        _ => Some(Vec::new()),
    })
}

fn refused(handle: &Handle, problem: &Problem) -> c_int {
    explain(handle, problem);
    PAM_AUTH_ERR
}

fn verify(handle: &Handle, user: &str, way: Way) -> c_int {
    let request = Request::Verify {
        user: user.to_owned(),
        way,
    };
    match converse(handle, &request) {
        Some(Reply::Verified(token)) => {
            if token.is_some_and(|token| !handle.stash_token(&token)) || !handle.mark(VERIFIED) {
                return PAM_SERVICE_ERR;
            }
            PAM_SUCCESS
        }
        Some(Reply::PasswordBack) => {
            handle.tell(PASSWORD_BACK, false);
            PAM_IGNORE
        }
        Some(Reply::Refused(problem)) => refused(handle, &problem),
        _ => PAM_AUTH_ERR,
    }
}

/// Confirms it's an administrator with a key or card, the one chosen or,
/// without a choice, the one plugged in. Anything else is left to the
/// fingerprint's and password's rules after it.
fn confirm(handle: &Handle, user: &str, way: Option<Way>) -> c_int {
    let request = Request::Confirm {
        user: user.to_owned(),
        way,
    };
    match converse(handle, &request) {
        Some(Reply::Verified(_)) => PAM_SUCCESS,
        Some(Reply::Refused(problem)) => refused(handle, &problem),
        Some(Reply::Skipped) | None => PAM_IGNORE,
        Some(_) => PAM_AUTH_ERR,
    }
}

/// Asks which way to confirm with, when there's more than one from where
/// this runs, and leaves the choice for the rules after it.
fn choose(handle: &Handle, user: &str) -> c_int {
    let ways = service::ways(user);
    let chosen = match ways.as_slice() {
        [] => {
            handle.tell(PASSWORD_OFF, true);
            return PAM_AUTH_ERR;
        }
        [only] => only.clone(),
        [first, ..] => {
            let Some(answer) = handle.ask(&format!("Confirm with ({}): ", ways.join("/")), true)
            else {
                return PAM_CONV_ERR;
            };
            let answer = String::from_utf8_lossy(&answer).trim().to_owned();
            if ways.contains(&answer) {
                answer
            } else {
                first.clone()
            }
        }
    };
    if chosen == FINGERPRINT && !handle.mark(FINGERPRINT_CHOSEN) {
        return PAM_SERVICE_ERR;
    }
    confirming_way(&chosen).map_or(PAM_IGNORE, |way| confirm(handle, user, Some(way)))
}

/// Lets the password decide only while it may: someone who turned it off,
/// or whose organization did, signs in another way, unless nothing else is
/// left.
fn password(handle: &Handle, user: &str, confirming: bool) -> c_int {
    if service::password_allowed(user, confirming) {
        PAM_IGNORE
    } else {
        handle.tell(PASSWORD_OFF, true);
        PAM_AUTH_ERR
    }
}

/// Lets the fingerprint reader's rules after it run only while the
/// organization lets fingerprints count.
fn fingerprint(user: &str, confirming: bool) -> c_int {
    if service::fingerprint_allowed(user, confirming) {
        PAM_SUCCESS
    } else {
        PAM_IGNORE
    }
}

/// Whether a security key or card signed this person in earlier in the same
/// rules, so the password's rules after it can be skipped.
fn verified(handle: &Handle) -> c_int {
    if handle.has_data(VERIFIED) {
        PAM_SUCCESS
    } else {
        PAM_IGNORE
    }
}

/// Succeeds unless the fingerprint was chosen, so the rules can skip the
/// reader for every other way.
fn unless_fingerprint(handle: &Handle) -> c_int {
    if handle.has_data(FINGERPRINT_CHOSEN) {
        PAM_IGNORE
    } else {
        PAM_SUCCESS
    }
}

fn authenticate(handle: &Handle, mode: Mode) -> c_int {
    match mode {
        Mode::Local => return storage::local(handle),
        Mode::Startup => return storage::startup(handle),
        Mode::Storage => return storage::remember(handle),
        Mode::Verified => return verified(handle),
        Mode::UnlessFingerprint => return unless_fingerprint(handle),
        _ => {}
    }
    let Some(user) = handle.user() else {
        return PAM_USER_UNKNOWN;
    };
    let mode = match mode {
        Mode::SignIn => match handle.text_data(METHOD).as_deref() {
            Some(FINGERPRINT) if handle.has_data(FINGERPRINT_VERIFIED) => {
                return match fingerprint(&user, false) {
                    PAM_SUCCESS => PAM_IGNORE,
                    _ => PAM_AUTH_ERR,
                };
            }
            Some("security-key") => Mode::Way(Way::SecurityKey),
            Some("smart-card") => Mode::Way(Way::SmartCard),
            Some("recovery-key") => Mode::Way(Way::RecoveryKey),
            _ if storage::has_recovery(handle) => return PAM_IGNORE,
            _ => Mode::Password { confirming: false },
        },
        mode => mode,
    };
    match mode {
        Mode::Way(way) => verify(handle, &user, way),
        Mode::Confirm => choose(handle, &user),
        Mode::ConfirmPlugged => confirm(handle, &user, None),
        Mode::Fingerprint { confirming } => fingerprint(&user, confirming),
        Mode::Password { confirming } => password(handle, &user, confirming),
        _ => password(handle, &user, false),
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn pam_sm_authenticate(
    pamh: *mut PamHandle,
    _: c_int,
    argc: c_int,
    argv: *const *const c_char,
) -> c_int {
    let Some(mode) = mode(argc, argv) else {
        return PAM_SERVICE_ERR;
    };
    catch_unwind(AssertUnwindSafe(|| authenticate(&Handle(pamh), mode))).unwrap_or(PAM_SERVICE_ERR)
}

#[unsafe(no_mangle)]
pub extern "C" fn pam_sm_setcred(
    pamh: *mut PamHandle,
    _: c_int,
    _: c_int,
    _: *const *const c_char,
) -> c_int {
    catch_unwind(AssertUnwindSafe(|| {
        let handle = Handle(pamh);
        if handle.has_data(storage::AUTHENTICATED) {
            PAM_SUCCESS
        } else {
            verified(&handle)
        }
    }))
    .unwrap_or(PAM_SERVICE_ERR)
}
