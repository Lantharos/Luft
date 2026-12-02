//! What keeps a lock from being forged. Every lock has a random lock key,
//! sealed to each way in with a key only that way derives, and a MAC under the
//! lock key over everything the lock holds. Recipients are public, so anyone
//! could write a header that opens with someone's password; only the lock key
//! proves it was written by someone who could open it, so edits are never
//! locked to a recipient a stranger slipped in.

use age_core::primitives::{aead_decrypt, aead_encrypt, hkdf};
use age_core::secrecy::ExposeSecret;
use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;
use zeroize::Zeroizing;

use super::seeds::{self, Seed};

pub type LockKey = Zeroizing<[u8; 32]>;

const SEAL_LABEL: &[u8] = b"luft.computer/encrypted-files/lock-key";
const SALT_BYTES: usize = 16;

pub fn new_lock_key() -> LockKey {
    Zeroizing::new(seeds::random())
}

/// The lock key sealed with a key `seed` derives, under a salt of its own so no
/// key is used twice.
pub fn seal(lock_key: &LockKey, seed: &Seed) -> Vec<u8> {
    let salt: [u8; SALT_BYTES] = seeds::random();
    let key = Zeroizing::new(hkdf(&salt, SEAL_LABEL, seed.as_slice()));
    let mut sealed = salt.to_vec();
    sealed.extend(aead_encrypt(&key, lock_key.as_slice()));
    sealed
}

pub fn unseal(sealed: &[u8], seed: &Seed) -> Option<LockKey> {
    let (salt, encrypted) = sealed.split_at_checked(SALT_BYTES)?;
    let key = Zeroizing::new(hkdf(salt, SEAL_LABEL, seed.as_slice()));
    let opened = aead_decrypt(&key, 32, encrypted).ok()?;
    let mut lock_key = Zeroizing::new([0; 32]);
    lock_key.copy_from_slice(opened.expose_secret());
    Some(lock_key)
}

pub fn mac(lock_key: &LockKey, contents: &[u8]) -> [u8; 32] {
    let mut mac = <Hmac<Sha256> as KeyInit>::new_from_slice(lock_key.as_slice())
        .expect("HMAC takes keys of any length");
    mac.update(contents);
    mac.finalize().into_bytes().into()
}

pub fn mac_matches(lock_key: &LockKey, contents: &[u8], expected: &[u8]) -> bool {
    let mut mac = <Hmac<Sha256> as KeyInit>::new_from_slice(lock_key.as_slice())
        .expect("HMAC takes keys of any length");
    mac.update(contents);
    mac.verify_slice(expected).is_ok()
}
