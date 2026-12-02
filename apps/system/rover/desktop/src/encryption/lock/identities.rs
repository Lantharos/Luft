use std::cell::RefCell;
use std::collections::HashMap;

use age::secrecy::{ExposeSecret, SecretString};
use age::{DecryptError, Identity};
use age_core::format::{FileKey, Stanza};

use super::seal::{self, LockKey};
use super::seeds::{self, MOST_PASSWORD_WORK, PASSWORD_WORK, SALT_BYTES, Seed};
use super::{KEY_TAG, Lock, NATIVE_TAG, PASSWORD_TAG, native, parse_key, parse_password};
use crate::encryption::keys::{self, KeyProblem};

/// A lock that opened, checked against the lock key one of its ways sealed,
/// with the header it came in.
pub struct Unlocked {
    pub lock: Lock,
    pub lock_key: LockKey,
    pub header: Vec<Stanza>,
}

fn copied(stanzas: &[Stanza]) -> Vec<Stanza> {
    stanzas
        .iter()
        .map(|stanza| Stanza {
            tag: stanza.tag.clone(),
            args: stanza.args.clone(),
            body: stanza.body.clone(),
        })
        .collect()
}

/// Unwraps `native` with the identity `seed` makes, and checks that the lock
/// key it sealed vouches for every way in the header.
fn open(
    stanzas: &[Stanza],
    seed: &Seed,
    sealed: &[u8],
    native: &Stanza,
    unlocked: &RefCell<Option<Unlocked>>,
) -> Option<Result<FileKey, DecryptError>> {
    let file_key = match seeds::identity(seed).unwrap_stanza(native)? {
        Ok(file_key) => file_key,
        Err(error) => return Some(Err(error)),
    };
    let vouched = Lock::of(stanzas)
        .ok()
        .flatten()
        .zip(seal::unseal(sealed, seed));
    match vouched {
        Some((lock, lock_key)) if lock.vouched_for_by(&lock_key) => {
            *unlocked.borrow_mut() = Some(Unlocked {
                lock,
                lock_key,
                header: copied(stanzas),
            });
            Some(Ok(file_key))
        }
        _ => Some(Err(DecryptError::InvalidHeader)),
    }
}

/// Opens Luft stanzas locked to a password, deriving each salt's seed once so
/// files locked together open together at the cost of one derivation.
pub struct PasswordIdentity {
    password: SecretString,
    seeds: RefCell<HashMap<([u8; SALT_BYTES], u8), Seed>>,
    pub unlocked: RefCell<Option<Unlocked>>,
}

impl PasswordIdentity {
    pub fn new(password: SecretString) -> Self {
        Self {
            password,
            seeds: RefCell::default(),
            unlocked: RefCell::default(),
        }
    }
}

impl Identity for PasswordIdentity {
    fn unwrap_stanza(&self, stanza: &Stanza) -> Option<Result<FileKey, DecryptError>> {
        self.unwrap_stanzas(std::slice::from_ref(stanza))
    }

    fn unwrap_stanzas(&self, stanzas: &[Stanza]) -> Option<Result<FileKey, DecryptError>> {
        let stanza = stanzas.iter().find(|stanza| stanza.tag == PASSWORD_TAG)?;
        let (Some(locked), Some(native)) = (parse_password(stanza), native(stanza)) else {
            return Some(Err(DecryptError::InvalidHeader));
        };
        if locked.work > MOST_PASSWORD_WORK {
            return Some(Err(DecryptError::ExcessiveWork {
                required: locked.work,
                target: PASSWORD_WORK,
            }));
        }
        let seed = self
            .seeds
            .borrow_mut()
            .entry((locked.salt, locked.work))
            .or_insert_with(|| {
                seeds::from_password(
                    self.password.expose_secret().as_bytes(),
                    &locked.salt,
                    locked.work,
                )
            })
            .clone();
        open(stanzas, &seed, &locked.sealed, &native, &self.unlocked)
    }
}

/// A security key's credential and the salt it derives a seed from.
type Credential = (Vec<u8>, [u8; 32]);

/// Opens Luft stanzas locked to a security key that's plugged in, asking it for
/// a touch, and its PIN when the stanza says so, once for each credential.
pub struct KeyIdentity {
    pin: Option<SecretString>,
    seeds: RefCell<HashMap<Credential, Seed>>,
    problem: RefCell<Option<KeyProblem>>,
    pub unlocked: RefCell<Option<Unlocked>>,
}

impl KeyIdentity {
    pub fn new(pin: Option<SecretString>) -> Self {
        Self {
            pin,
            seeds: RefCell::default(),
            problem: RefCell::default(),
            unlocked: RefCell::default(),
        }
    }

    pub fn problem(&self) -> Option<KeyProblem> {
        self.problem.borrow().clone()
    }

    fn seed(&self, credential: Vec<u8>, salt: [u8; 32], pin: bool) -> Option<Seed> {
        if let Some(seed) = self.seeds.borrow().get(&(credential.clone(), salt)) {
            return Some(seed.clone());
        }
        let pin = match (pin, &self.pin) {
            (false, _) => None,
            (true, Some(pin)) => Some(pin.expose_secret()),
            (true, None) => {
                *self.problem.borrow_mut() = Some(KeyProblem::NeedsPin);
                return None;
            }
        };
        match keys::secret(&credential, &salt, pin) {
            Ok(secret) => {
                let seed = seeds::from_key_secret(&secret, &salt);
                self.seeds
                    .borrow_mut()
                    .insert((credential, salt), seed.clone());
                Some(seed)
            }
            Err(problem) => {
                let mut known = self.problem.borrow_mut();
                if known.as_ref().is_none_or(|known| problem.outranks(known)) {
                    *known = Some(problem);
                }
                None
            }
        }
    }
}

impl Identity for KeyIdentity {
    fn unwrap_stanza(&self, stanza: &Stanza) -> Option<Result<FileKey, DecryptError>> {
        self.unwrap_stanzas(std::slice::from_ref(stanza))
    }

    fn unwrap_stanzas(&self, stanzas: &[Stanza]) -> Option<Result<FileKey, DecryptError>> {
        stanzas
            .iter()
            .filter(|stanza| stanza.tag == KEY_TAG)
            .find_map(|stanza| {
                let (Some(locked), Some(native)) = (parse_key(stanza), native(stanza)) else {
                    return Some(Err(DecryptError::InvalidHeader));
                };
                let seed =
                    self.seed(locked.key.credential()?, locked.key.salt()?, locked.key.pin)?;
                open(stanzas, &seed, &locked.sealed, &native, &self.unlocked)
            })
    }
}

/// Opens a Luft lock with its recovery key, which is an ordinary age identity.
pub struct RecoveryIdentity {
    seed: Seed,
    pub unlocked: RefCell<Option<Unlocked>>,
}

impl RecoveryIdentity {
    pub fn new(seed: Seed) -> Self {
        Self {
            seed,
            unlocked: RefCell::default(),
        }
    }
}

impl Identity for RecoveryIdentity {
    fn unwrap_stanza(&self, stanza: &Stanza) -> Option<Result<FileKey, DecryptError>> {
        self.unwrap_stanzas(std::slice::from_ref(stanza))
    }

    fn unwrap_stanzas(&self, stanzas: &[Stanza]) -> Option<Result<FileKey, DecryptError>> {
        let lock = Lock::of(stanzas).ok().flatten()?;
        if lock.recovery.recipient != seeds::identity(&self.seed).to_public() {
            return None;
        }
        stanzas
            .iter()
            .filter(|stanza| stanza.tag == NATIVE_TAG)
            .find_map(|native| {
                open(
                    stanzas,
                    &self.seed,
                    &lock.recovery.sealed,
                    native,
                    &self.unlocked,
                )
            })
    }
}

/// Reads a header's stanzas and opens nothing.
#[derive(Default)]
pub struct Probe {
    pub stanzas: RefCell<Vec<Stanza>>,
}

impl Identity for Probe {
    fn unwrap_stanza(&self, _: &Stanza) -> Option<Result<FileKey, DecryptError>> {
        None
    }

    fn unwrap_stanzas(&self, stanzas: &[Stanza]) -> Option<Result<FileKey, DecryptError>> {
        *self.stanzas.borrow_mut() = copied(stanzas);
        None
    }
}
