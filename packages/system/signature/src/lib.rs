use std::fmt;

use aws_lc_rs::signature::{
    ED25519, Ed25519KeyPair, KeyPair, ML_DSA_65, ML_DSA_65_SIGNING, PqdsaKeyPair, UnparsedPublicKey,
};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;

const HALF_SEED: usize = 32;
const SEED: usize = 2 * HALF_SEED;
const ED25519_PUBLIC: usize = 32;
const ML_DSA_PUBLIC: usize = 1952;
const PUBLIC: usize = ED25519_PUBLIC + ML_DSA_PUBLIC;
pub const ED25519_SIGNATURE: usize = 64;
pub const ML_DSA_SIGNATURE: usize = 3309;
const SIGNATURE: usize = ED25519_SIGNATURE + ML_DSA_SIGNATURE;

fn decoded<const N: usize>(text: &str) -> Option<[u8; N]> {
    STANDARD.decode(text.trim()).ok()?.try_into().ok()
}

/// A private key: an Ed25519 key and an ML-DSA-65 key, each made from its half of one seed.
pub struct SecretKey {
    seed: [u8; SEED],
    ed25519: Ed25519KeyPair,
    ml_dsa: PqdsaKeyPair,
}

impl Drop for SecretKey {
    fn drop(&mut self) {
        for byte in &mut self.seed {
            unsafe { std::ptr::write_volatile(byte, 0) };
        }
        std::sync::atomic::compiler_fence(std::sync::atomic::Ordering::SeqCst);
    }
}

impl SecretKey {
    pub fn generate() -> Self {
        let mut seed = [0; SEED];
        aws_lc_rs::rand::fill(&mut seed).expect("the system's random generator is always there");
        Self::from_seed(seed)
    }

    pub fn from_seed(seed: [u8; SEED]) -> Self {
        let (ed25519, ml_dsa) = seed.split_at(HALF_SEED);
        Self {
            ed25519: Ed25519KeyPair::from_seed_unchecked(ed25519)
                .expect("every 32 bytes are an Ed25519 seed"),
            ml_dsa: PqdsaKeyPair::from_seed(&ML_DSA_65_SIGNING, ml_dsa)
                .expect("every 32 bytes are an ML-DSA seed"),
            seed,
        }
    }

    pub fn read(text: &str) -> Option<Self> {
        decoded(text).map(Self::from_seed)
    }

    pub fn text(&self) -> String {
        STANDARD.encode(self.seed)
    }

    pub fn public(&self) -> PublicKey {
        let mut bytes = [0; PUBLIC];
        bytes[..ED25519_PUBLIC].copy_from_slice(self.ed25519.public_key().as_ref());
        bytes[ED25519_PUBLIC..].copy_from_slice(self.ml_dsa.public_key().as_ref());
        PublicKey(bytes)
    }

    pub fn sign(&self, message: &[u8]) -> Signature {
        let mut bytes = [0; SIGNATURE];
        bytes[..ED25519_SIGNATURE].copy_from_slice(self.ed25519.sign(message).as_ref());
        let written = self
            .ml_dsa
            .sign(message, &mut bytes[ED25519_SIGNATURE..])
            .expect("ML-DSA signs any message");
        debug_assert_eq!(written, ML_DSA_SIGNATURE);
        Signature(bytes)
    }
}

/// The public half of a [`SecretKey`].
#[derive(Clone, PartialEq, Eq)]
pub struct PublicKey([u8; PUBLIC]);

impl PublicKey {
    pub fn from_bytes(bytes: &[u8]) -> Option<Self> {
        let bytes: [u8; PUBLIC] = bytes.try_into().ok()?;
        let (ed25519, ml_dsa) = bytes.split_at(ED25519_PUBLIC);
        UnparsedPublicKey::new(&ED25519, ed25519).parse().ok()?;
        UnparsedPublicKey::new(&ML_DSA_65, ml_dsa).parse().ok()?;
        Some(Self(bytes))
    }

    pub fn read(text: &str) -> Option<Self> {
        Self::from_bytes(&decoded::<PUBLIC>(text)?)
    }

    pub fn as_bytes(&self) -> &[u8] {
        &self.0
    }

    pub fn text(&self) -> String {
        STANDARD.encode(self.0)
    }

    /// Whether both halves of `signature` are this key's over `message`.
    pub fn verify(&self, message: &[u8], signature: &Signature) -> bool {
        let (ed25519_key, ml_dsa_key) = self.0.split_at(ED25519_PUBLIC);
        let (ed25519, ml_dsa) = signature.0.split_at(ED25519_SIGNATURE);
        UnparsedPublicKey::new(&ED25519, ed25519_key)
            .verify(message, ed25519)
            .is_ok()
            && UnparsedPublicKey::new(&ML_DSA_65, ml_dsa_key)
                .verify(message, ml_dsa)
                .is_ok()
    }
}

impl fmt::Debug for PublicKey {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text())
    }
}

/// An Ed25519 signature and an ML-DSA-65 signature over the same message.
pub struct Signature([u8; SIGNATURE]);

impl Signature {
    pub fn from_bytes(bytes: &[u8]) -> Option<Self> {
        bytes.try_into().ok().map(Self)
    }

    /// The signature kept as two files, the way OpenSSL makes and checks each half.
    pub fn from_parts(ed25519: &[u8], ml_dsa: &[u8]) -> Option<Self> {
        (ed25519.len() == ED25519_SIGNATURE)
            .then(|| Self::from_bytes(&[ed25519, ml_dsa].concat()))
            .flatten()
    }

    pub fn read(text: &str) -> Option<Self> {
        decoded(text).map(Self)
    }

    pub fn as_bytes(&self) -> &[u8] {
        &self.0
    }

    pub fn text(&self) -> String {
        STANDARD.encode(self.0)
    }
}

#[cfg(test)]
mod tests;
