use age::pq;
use age_core::primitives::{bech32_decode, bech32_encode, hkdf_into};
use zeroize::Zeroizing;

pub type Seed = Zeroizing<[u8; 32]>;

#[cfg(not(test))]
pub const PASSWORD_WORK: u8 = 18;
#[cfg(test)]
pub const PASSWORD_WORK: u8 = 10;
pub const MOST_PASSWORD_WORK: u8 = 20;
pub const SALT_BYTES: usize = 16;

const IDENTITY_PREFIX: bech32::Hrp = bech32::Hrp::parse_unchecked("age-secret-key-pq-");
const PASSWORD_LABEL: &[u8] = b"luft.computer/encrypted-files/password";
const KEY_LABEL: &[u8] = b"luft.computer/encrypted-files/security-key";

pub fn identity(seed: &Seed) -> pq::Identity {
    let mut encoded = Zeroizing::new(bech32_encode(IDENTITY_PREFIX, seed.as_slice()));
    encoded.make_ascii_uppercase();
    encoded
        .parse()
        .expect("every 32 bytes make a post-quantum identity")
}

/// The seed a recovery key, as people type it, stands for.
pub fn from_recovery_key(typed: &str) -> Option<Seed> {
    bech32_decode(
        typed,
        |_| (),
        |hrp| {
            (hrp.as_str().eq_ignore_ascii_case(IDENTITY_PREFIX.as_str()))
                .then_some(())
                .ok_or(())
        },
        |_, bytes| {
            let mut seed = Zeroizing::new([0; 32]);
            let mut length = 0;
            for byte in bytes {
                *seed.get_mut(length).ok_or(())? = byte;
                length += 1;
            }
            (length == seed.len()).then_some(seed).ok_or(())
        },
    )
    .ok()
}

pub fn from_password(password: &[u8], salt: &[u8; SALT_BYTES], work: u8) -> Seed {
    let mut labelled = [0; PASSWORD_LABEL.len() + SALT_BYTES];
    labelled[..PASSWORD_LABEL.len()].copy_from_slice(PASSWORD_LABEL);
    labelled[PASSWORD_LABEL.len()..].copy_from_slice(salt);
    let params = scrypt::Params::new(work, 8, 1).expect("the work factor is within bounds");
    let mut seed = Zeroizing::new([0; 32]);
    scrypt::scrypt(password, &labelled, &params, seed.as_mut_slice())
        .expect("32 bytes is a valid scrypt output");
    seed
}

pub fn from_key_secret(secret: &[u8; 32], salt: &[u8; 32]) -> Seed {
    let mut seed = Zeroizing::new([0; 32]);
    hkdf_into(salt, KEY_LABEL, secret, &mut seed);
    seed
}

pub fn random<const N: usize>() -> [u8; N] {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).expect("the system has randomness");
    bytes
}
