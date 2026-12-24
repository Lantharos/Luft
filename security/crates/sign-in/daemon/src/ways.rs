use std::ffi::CStr;
use std::fs;
use std::path::Path;

use crate::store::Person;

const FINGERPRINTS: &str = "/var/lib/fprint";

pub const SECURITY_KEY: &str = "security-key";
pub const SMART_CARD: &str = "smart-card";
pub const FINGERPRINT: &str = "fingerprint";
pub const PASSWORD: &str = "password";

pub fn private_homes() -> bool {
    Path::new("/sysroot/luft-accounts")
        .try_exists()
        .unwrap_or(true)
}

pub fn prepared(uid: u32) -> bool {
    Path::new("/run/trustd/fingerprints")
        .join(uid.to_string())
        .is_file()
}

fn account_id(uid: u32) -> Option<String> {
    #[derive(serde::Deserialize)]
    struct Account {
        id: String,
    }
    let bytes = fs::read(format!("/var/lib/luft-accounts/{uid}")).ok()?;
    let account = serde_json::from_slice::<Account>(&bytes).ok()?;
    (!account.id.contains('/') && !matches!(account.id.as_str(), "" | "." | ".."))
        .then_some(account.id)
}

pub fn locked(uid: u32) -> bool {
    private_homes()
        && account_id(uid).is_none_or(|id| {
            !Path::new("/run/trustd/homes")
                .join(id)
                .join("home")
                .is_dir()
        })
}

pub fn recent_password(uid: u32) -> bool {
    if !private_homes() {
        return true;
    }
    account_id(uid).is_some_and(|id| {
        fs::metadata(format!("/run/trustd/machine/accounts/{id}.password"))
            .and_then(|info| info.modified())
            .ok()
            .and_then(|time| time.elapsed().ok())
            .is_some_and(|age| age < std::time::Duration::from_secs(7 * 86400))
    })
}

/// Whether fprintd keeps a fingerprint of `user`, in any reader's folder.
pub fn has_fingerprints(user: &str) -> bool {
    fn any_file(path: &Path) -> bool {
        fs::read_dir(path)
            .into_iter()
            .flatten()
            .flatten()
            .any(|entry| {
                let path = entry.path();
                if path.is_dir() { any_file(&path) } else { true }
            })
    }
    !user.is_empty() && !user.contains('/') && any_file(&Path::new(FINGERPRINTS).join(user))
}

/// The ways someone can sign in, best first. Password comes last, and only
/// while they keep it on or nothing else is left, so turning it off can
/// never lock anyone out.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Ways {
    pub security_key: bool,
    pub smart_card: bool,
    pub fingerprint: bool,
    pub password_chosen: bool,
}

impl Ways {
    pub fn of(person: &Person, fingerprint: bool) -> Self {
        Self {
            security_key: !person.keys.is_empty(),
            smart_card: !person.cards.is_empty(),
            fingerprint,
            password_chosen: person.password,
        }
    }

    pub fn has_another(self) -> bool {
        self.security_key || self.smart_card || self.fingerprint
    }

    pub fn password(self) -> bool {
        self.password_chosen || !self.has_another()
    }

    pub fn names(self) -> Vec<String> {
        self.usable(true)
    }

    /// The ways that count from where someone is: away from the computer,
    /// over SSH for one, only the password, and only while it's allowed.
    pub fn usable(self, at_computer: bool) -> Vec<String> {
        [
            (at_computer && self.security_key, SECURITY_KEY),
            (at_computer && self.smart_card, SMART_CARD),
            (at_computer && self.fingerprint, FINGERPRINT),
            (self.password(), PASSWORD),
        ]
        .into_iter()
        .filter(|(available, _)| *available)
        .map(|(_, name)| name.to_owned())
        .collect()
    }
}

pub fn user_name(uid: u32) -> Option<String> {
    let mut pwd = std::mem::MaybeUninit::<libc::passwd>::uninit();
    let mut buf = vec![0u8; 4096];
    let mut result = std::ptr::null_mut();
    let status = unsafe {
        libc::getpwuid_r(
            uid,
            pwd.as_mut_ptr(),
            buf.as_mut_ptr().cast(),
            buf.len(),
            &raw mut result,
        )
    };
    (status == 0 && !result.is_null()).then(|| {
        let pwd = unsafe { pwd.assume_init() };
        unsafe { CStr::from_ptr(pwd.pw_name) }
            .to_string_lossy()
            .into_owned()
    })
}

pub fn uid_of(name: &str) -> Option<u32> {
    let name = std::ffi::CString::new(name).ok()?;
    let mut pwd = std::mem::MaybeUninit::<libc::passwd>::uninit();
    let mut buf = vec![0u8; 4096];
    let mut result = std::ptr::null_mut();
    let status = unsafe {
        libc::getpwnam_r(
            name.as_ptr(),
            pwd.as_mut_ptr(),
            buf.as_mut_ptr().cast(),
            buf.len(),
            &raw mut result,
        )
    };
    (status == 0 && !result.is_null()).then(|| unsafe { pwd.assume_init() }.pw_uid)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_stays_until_another_way_is_there() {
        let person = Person {
            password: false,
            ..Person::default()
        };
        let nothing_else = Ways::of(&person, false);
        assert!(nothing_else.password());
        assert_eq!(nothing_else.names(), [PASSWORD]);
        let fingerprint = Ways::of(&person, true);
        assert!(!fingerprint.password());
        assert_eq!(fingerprint.names(), [FINGERPRINT]);
    }

    #[test]
    fn ways_come_best_first() {
        let mut person = Person::default();
        person.cards.push(crate::store::SmartCard {
            id: "c".into(),
            name: "Badge".into(),
            certificate: Vec::new(),
            wrap: None,
            reader: None,
        });
        assert_eq!(
            Ways::of(&person, true).names(),
            [SMART_CARD, FINGERPRINT, PASSWORD]
        );
    }

    #[test]
    fn away_from_the_computer_only_an_allowed_password_counts() {
        let mut person = Person::default();
        person.cards.push(crate::store::SmartCard {
            id: "c".into(),
            name: "Badge".into(),
            certificate: Vec::new(),
            wrap: None,
            reader: None,
        });
        assert_eq!(Ways::of(&person, true).usable(false), [PASSWORD]);
        person.password = false;
        assert!(Ways::of(&person, true).usable(false).is_empty());
    }
}
