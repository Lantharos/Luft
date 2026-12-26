use std::ffi::CStr;
use std::io;
use std::os::unix::net::UnixStream;
use std::time::Duration;

use serde::{Deserialize, Serialize};

pub use luft_keyring_wire::{FrameError, Secret, Token, read, write};

pub const SOCKET: &str = "/run/luft-sign-in/verify";
pub const STORAGE: &str = "/run/luft-sign-in/storage";
pub const GATE: &str = "/run/luft-sign-in/migration";
/// There once trustd has undone what was changed in the account files while storage was locked.
pub const SETTLED: &str = "/run/trustd/accounts-settled";
/// The PAM setting with the seconds until a password may be tried again.
pub const DELAY: &CStr = c"LUFT_PASSWORD_DELAY";
pub const MIGRATION: &str = "/run/luft-sign-in/migration/prepare";

#[derive(Serialize, Deserialize)]
pub enum Migration {
    Check(String),
    /// The digest of someone's key, to save it or to compare it with the one that's saved.
    Enroll(String, [u8; 32]),
    /// Someone doesn't have the key they saved any more.
    Forget(String),
    /// Which of the settings people made themselves the new system won't use.
    Settings,
    Prepare {
        user: String,
        personal: Secret,
        /// What opens the drive when it's encrypted already.
        disk: Option<Secret>,
    },
    /// Someone signs in because the upgrade can't go on. Nothing answers it.
    Later,
}

#[derive(Serialize, Deserialize)]
pub enum Preparation {
    Personal,
    /// Who still has to save a key.
    Waiting(Vec<String>),
    Enrolled,
    Unencrypted,
    /// The files in `/etc` that the new system brings itself.
    LeftOut(Vec<String>),
    /// How much of the new system is downloaded, in percent. Another answer follows.
    Downloading(u8),
    /// Only a restart is left.
    Ready,
    WrongKey,
    Power,
    /// The new system can't be downloaded without the internet.
    Offline,
    /// How many gigabytes have to be freed first.
    Space(u64),
    /// An update waits for a restart.
    Update,
    /// The recovery key is of the older kind, which has to be replaced first.
    OlderKey,
    /// The drive or the accounts are set up in a way that can't be upgraded.
    Unsupported,
    Failed,
}

pub const LEASES: &str = "/run/trustd/leases";

pub fn exchange(message: Session) -> io::Result<Admission> {
    let mut socket = UnixStream::connect(STORAGE)?;
    socket.set_write_timeout(Some(Duration::from_secs(10)))?;
    socket.set_read_timeout(Some(Duration::from_secs(180)))?;
    write(&mut socket, &message).map_err(io::Error::other)?;
    drop(message);
    read(&mut socket).map_err(io::Error::other)
}

pub fn lease(uid: u32) -> String {
    format!("{LEASES}/{uid}")
}

#[derive(PartialEq, Eq, Serialize, Deserialize)]
pub enum Admission {
    Derived(Secret),
    Wait(u64),
    Ready,
    Machine,
    Activate,
    Managed,
    CreateRecovery,
    ConfirmRecovery,
    OtherAccounts,
    Administrator,
    StartupUnavailable,
    Denied,
    Failed(String),
}

#[derive(Serialize, Deserialize)]
pub enum Session {
    Configure {
        user: String,
        password: Secret,
        derived: Option<Secret>,
        phrase: Option<Secret>,
    },
    Password {
        user: String,
        password: Secret,
        recovery: Option<Secret>,
        remote: bool,
    },
    Startup {
        user: String,
        recovery: Option<Secret>,
    },
    Open {
        uid: u32,
        user: String,
        authenticator: Option<String>,
        credential: Secret,
        derived: Option<Secret>,
        recovery: Option<Secret>,
    },
    Close {
        uid: u32,
    },
    /// Nobody signed in after their password was right.
    Release,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Way {
    SecurityKey,
    SmartCard,
    RecoveryKey,
}

#[derive(Debug, Serialize, Deserialize)]
pub enum Request {
    Verify {
        user: String,
        way: Way,
    },
    /// Confirms it's `user` for an administrator's prompt or sudo, with the
    /// way they chose, or with whatever key or card is plugged in.
    Confirm {
        user: String,
        way: Option<Way>,
    },
    /// The ways `user` may confirm it's them from where the caller runs.
    Ways {
        user: String,
    },
    /// Whether `user` may use their password, to sign in or, with `confirming`, to confirm
    /// it's them for an administrator's prompt or sudo.
    PasswordAllowed {
        user: String,
        confirming: bool,
    },
    FingerprintAllowed {
        user: String,
        confirming: bool,
    },
    Answer(Secret),
}

#[derive(Debug, Serialize, Deserialize)]
pub enum Reply {
    Ask(Question),
    Tell(Notice),
    Verified(Option<Token>),
    PasswordBack,
    Refused(Problem),
    Allowed(bool),
    Ways(Vec<String>),
    Skipped,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Question {
    KeyPin,
    CardPin,
    RecoveryKey,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Notice {
    PlugInKey,
    TouchKey,
    InsertCard,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Problem {
    NothingEnrolled,
    NotEnrolledHere,
    WrongPin { tries_left: Option<u8> },
    Blocked,
    WrongRecoveryKey,
    NotHere,
    TimedOut,
    Failed(String),
}
