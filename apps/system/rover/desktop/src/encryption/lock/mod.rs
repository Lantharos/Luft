//! How a file or vault is locked: the ways that open it, written as age
//! recipient stanzas. Every way carries its public recipient, so Rover writes a
//! changed file again without asking for a password or a key, and the lock key
//! in [`seal`] keeps anyone else from writing a lock that passes for it.

mod identities;
mod seal;
pub mod seeds;

use std::collections::HashSet;

use age::pq;
use age::{EncryptError, Recipient};
use age_core::format::{FileKey, Stanza};
use base64::Engine;
use base64::prelude::BASE64_STANDARD_NO_PAD as BASE64;
use serde::{Deserialize, Serialize};
use specta::Type;
use zeroize::Zeroizing;

pub use identities::{KeyIdentity, PasswordIdentity, Probe, RecoveryIdentity, Unlocked};
pub use seal::LockKey;
use seeds::{PASSWORD_WORK, SALT_BYTES, Seed};

const PASSWORD_TAG: &str = "luft-password";
const KEY_TAG: &str = "luft-security-key";
const RECOVERY_TAG: &str = "luft-recovery";
const NATIVE_TAG: &str = "mlkem768x25519";
const SCRYPT_TAG: &str = "scrypt";
const WRAPPED_BYTES: usize = 32;
const CANONICAL: &[u8] = b"luft.computer/encrypted-files/lock\n";

/// A security key that opens a file, as the key made it. Nothing here is
/// secret: the key derives the secret from its credential and salt.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SecurityKey {
    pub credential: String,
    pub salt: String,
    pub pin: bool,
    pub name: String,
    pub recipient: String,
}

impl SecurityKey {
    pub fn new(credential: &[u8], salt: &[u8; 32], pin: bool, name: String, seed: &Seed) -> Self {
        Self {
            credential: BASE64.encode(credential),
            salt: BASE64.encode(salt),
            pin,
            name,
            recipient: seeds::identity(seed).to_public().to_string(),
        }
    }

    pub fn credential(&self) -> Option<Vec<u8>> {
        BASE64.decode(&self.credential).ok()
    }

    pub fn salt(&self) -> Option<[u8; 32]> {
        BASE64.decode(&self.salt).ok()?.try_into().ok()
    }
}

#[derive(Clone)]
pub struct Password {
    salt: [u8; SALT_BYTES],
    work: u8,
    recipient: pq::Recipient,
    sealed: Vec<u8>,
}

#[derive(Clone)]
pub struct Key {
    pub key: SecurityKey,
    sealed: Vec<u8>,
}

#[derive(Clone)]
pub struct Recovery {
    recipient: pq::Recipient,
    sealed: Vec<u8>,
}

#[derive(Clone)]
pub struct Lock {
    pub password: Option<Password>,
    pub keys: Vec<Key>,
    pub recovery: Recovery,
    mac: [u8; 32],
}

/// Makes the parts of a lock, all sealing the same lock key.
pub struct Sealer {
    lock_key: LockKey,
}

impl Sealer {
    pub fn new() -> Self {
        Self {
            lock_key: seal::new_lock_key(),
        }
    }

    pub fn of(lock_key: LockKey) -> Self {
        Self { lock_key }
    }

    pub fn password(&self, password: &[u8]) -> Password {
        let salt = seeds::random();
        let seed = seeds::from_password(password, &salt, PASSWORD_WORK);
        Password {
            salt,
            work: PASSWORD_WORK,
            recipient: seeds::identity(&seed).to_public(),
            sealed: seal::seal(&self.lock_key, &seed),
        }
    }

    pub fn key(&self, key: SecurityKey, seed: &Seed) -> Key {
        Key {
            key,
            sealed: seal::seal(&self.lock_key, seed),
        }
    }

    /// A new recovery way, and the seed of the recovery key that opens it.
    pub fn recovery(&self) -> (Recovery, Seed) {
        let seed: Seed = Zeroizing::new(seeds::random());
        (
            Recovery {
                recipient: seeds::identity(&seed).to_public(),
                sealed: seal::seal(&self.lock_key, &seed),
            },
            seed,
        )
    }

    pub fn lock(&self, password: Option<Password>, keys: Vec<Key>, recovery: Recovery) -> Lock {
        let mut lock = Lock {
            password,
            keys,
            recovery,
            mac: [0; 32],
        };
        lock.mac = seal::mac(&self.lock_key, &lock.canonical());
        lock
    }
}

/// The ways that open a file, for people to see and change.
#[derive(Clone, Debug, Default, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Ways {
    pub password: bool,
    pub keys: Vec<SecurityKey>,
    pub recovery: bool,
    /// Locked to a password with plain age, as files shared with a password are.
    pub shared_password: bool,
    /// Locked to someone's own key, as files shared with a person are.
    pub shared_key: bool,
}

impl Ways {
    pub(crate) fn of(stanzas: &[Stanza]) -> Result<Self, ()> {
        let lock = Lock::of(stanzas)?;
        Ok(Self {
            password: lock.as_ref().is_some_and(|lock| lock.password.is_some()),
            recovery: lock.is_some(),
            keys: lock
                .as_ref()
                .map(|lock| lock.keys.iter().map(|key| key.key.clone()).collect())
                .unwrap_or_default(),
            shared_password: stanzas.iter().any(|stanza| stanza.tag == SCRYPT_TAG),
            shared_key: lock.is_none() && stanzas.iter().any(|stanza| stanza.tag == NATIVE_TAG),
        })
    }
}

impl Lock {
    /// The lock in a file's header, or none for a file Luft didn't lock. A
    /// Luft stanza that doesn't parse fails the whole lock, so a way is never
    /// dropped without a word.
    pub fn of(stanzas: &[Stanza]) -> Result<Option<Self>, ()> {
        let mut password = None;
        let mut keys = Vec::new();
        let mut recovery = None;
        for stanza in stanzas {
            match stanza.tag.as_str() {
                PASSWORD_TAG if password.is_none() => {
                    password = Some(parse_password(stanza).ok_or(())?)
                }
                PASSWORD_TAG => return Err(()),
                KEY_TAG => keys.push(parse_key(stanza).ok_or(())?),
                RECOVERY_TAG if recovery.is_none() => {
                    recovery = Some(parse_recovery(stanza).ok_or(())?)
                }
                RECOVERY_TAG => return Err(()),
                _ => {}
            }
        }
        match recovery {
            Some((recovery, mac)) => Ok(Some(Self {
                password,
                keys,
                recovery,
                mac,
            })),
            None if password.is_none() && keys.is_empty() => Ok(None),
            None => Err(()),
        }
    }

    /// Whether the lock key opened from one way vouches for the whole lock.
    pub fn vouched_for_by(&self, lock_key: &LockKey) -> bool {
        seal::mac_matches(lock_key, &self.canonical(), &self.mac)
    }

    fn canonical(&self) -> Vec<u8> {
        let mut text = CANONICAL.to_vec();
        let mut line = |parts: &[&str]| {
            text.extend_from_slice(parts.join(" ").as_bytes());
            text.push(b'\n');
        };
        if let Some(password) = &self.password {
            line(&[
                PASSWORD_TAG,
                &BASE64.encode(password.salt),
                &password.work.to_string(),
                &password.recipient.to_string(),
                &BASE64.encode(&password.sealed),
            ]);
        }
        for Key { key, sealed } in &self.keys {
            line(&[
                KEY_TAG,
                &key.credential,
                &key.salt,
                if key.pin { "1" } else { "0" },
                &BASE64.encode(&key.name),
                &key.recipient,
                &BASE64.encode(sealed),
            ]);
        }
        line(&[
            RECOVERY_TAG,
            &self.recovery.recipient.to_string(),
            &BASE64.encode(&self.recovery.sealed),
        ]);
        text
    }
}

fn decoded(argument: &str) -> Option<Vec<u8>> {
    BASE64.decode(argument).ok()
}

fn parse_password(stanza: &Stanza) -> Option<Password> {
    let [salt, work, sealed, _] = &stanza.args[..] else {
        return None;
    };
    Some(Password {
        salt: decoded(salt)?.try_into().ok()?,
        work: work.parse().ok()?,
        recipient: recipient(stanza.body.get(WRAPPED_BYTES..)?)?,
        sealed: decoded(sealed)?,
    })
}

fn parse_key(stanza: &Stanza) -> Option<Key> {
    let [credential, salt, pin, name, sealed, _] = &stanza.args[..] else {
        return None;
    };
    let key = SecurityKey {
        credential: credential.clone(),
        salt: salt.clone(),
        pin: pin == "1",
        name: String::from_utf8(decoded(name)?).ok()?,
        recipient: recipient(stanza.body.get(WRAPPED_BYTES..)?)?.to_string(),
    };
    (key.credential().is_some() && key.salt().is_some()).then_some(Key {
        key,
        sealed: decoded(sealed)?,
    })
}

fn parse_recovery(stanza: &Stanza) -> Option<(Recovery, [u8; 32])> {
    let [sealed, mac] = &stanza.args[..] else {
        return None;
    };
    Some((
        Recovery {
            recipient: recipient(&stanza.body)?,
            sealed: decoded(sealed)?,
        },
        decoded(mac)?.try_into().ok()?,
    ))
}

fn recipient(bytes: &[u8]) -> Option<pq::Recipient> {
    std::str::from_utf8(bytes).ok()?.parse().ok()
}

/// The native stanza a Luft stanza carries: its last argument and the first
/// bytes of its body.
fn native(stanza: &Stanza) -> Option<Stanza> {
    Some(Stanza {
        tag: NATIVE_TAG.to_owned(),
        args: vec![stanza.args.last()?.clone()],
        body: stanza.body.get(..WRAPPED_BYTES)?.to_vec(),
    })
}

fn wrap(
    recipient: &pq::Recipient,
    file_key: &FileKey,
    tag: &str,
    mut args: Vec<String>,
) -> Result<(Stanza, HashSet<String>), EncryptError> {
    let (mut stanzas, labels) = recipient.wrap_file_key(file_key)?;
    let Stanza {
        args: native_args,
        mut body,
        ..
    } = stanzas.remove(0);
    args.extend(native_args);
    body.extend_from_slice(recipient.to_string().as_bytes());
    Ok((
        Stanza {
            tag: tag.to_owned(),
            args,
            body,
        },
        labels,
    ))
}

impl Recipient for Lock {
    fn wrap_file_key(
        &self,
        file_key: &FileKey,
    ) -> Result<(Vec<Stanza>, HashSet<String>), EncryptError> {
        let mut stanzas = Vec::new();
        if let Some(password) = &self.password {
            let args = vec![
                BASE64.encode(password.salt),
                password.work.to_string(),
                BASE64.encode(&password.sealed),
            ];
            stanzas.push(wrap(&password.recipient, file_key, PASSWORD_TAG, args)?.0);
        }
        for Key { key, sealed } in &self.keys {
            let recipient: pq::Recipient = key
                .recipient
                .parse()
                .map_err(|_| EncryptError::MissingRecipients)?;
            let args = vec![
                key.credential.clone(),
                key.salt.clone(),
                if key.pin { "1" } else { "0" }.to_owned(),
                BASE64.encode(&key.name),
                BASE64.encode(sealed),
            ];
            stanzas.push(wrap(&recipient, file_key, KEY_TAG, args)?.0);
        }
        let (native, labels) = self.recovery.recipient.wrap_file_key(file_key)?;
        stanzas.extend(native);
        stanzas.push(Stanza {
            tag: RECOVERY_TAG.to_owned(),
            args: vec![
                BASE64.encode(&self.recovery.sealed),
                BASE64.encode(self.mac),
            ],
            body: self.recovery.recipient.to_string().into_bytes(),
        });
        Ok((stanzas, labels))
    }
}

#[cfg(test)]
mod tests;
