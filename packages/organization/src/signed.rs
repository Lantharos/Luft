use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use ed25519_dalek::{Signature, Signer, SigningKey, VerifyingKey};
use sha2::{Digest, Sha256};

use crate::Error;

const MARK: &str = "# luft-signature: ";
const CONTEXT: &[u8] = b"luft-organization\0";

fn decoded<const N: usize>(text: &str) -> Option<[u8; N]> {
    STANDARD.decode(text.trim()).ok()?.try_into().ok()
}

fn message(body: &str) -> Vec<u8> {
    [CONTEXT, body.as_bytes()].concat()
}

/// Four groups of four hex digits of the SHA-256 of `data`.
pub(crate) fn fingerprint(data: &[u8]) -> String {
    Sha256::digest(data)
        .chunks(2)
        .take(4)
        .map(|pair| format!("{:02x}{:02x}", pair[0], pair[1]))
        .collect::<Vec<_>>()
        .join("-")
}

/// An organization's private key, which signs its enrollment and release files.
pub struct Key(SigningKey);

impl Key {
    pub fn generate() -> Self {
        let mut seed = [0; 32];
        getrandom::fill(&mut seed).expect("the kernel's random generator is always available");
        Self(SigningKey::from_bytes(&seed))
    }

    pub fn read(text: &str) -> Option<Self> {
        decoded(text).map(|seed| Self(SigningKey::from_bytes(&seed)))
    }

    pub fn text(&self) -> String {
        STANDARD.encode(self.0.to_bytes())
    }

    pub fn public(&self) -> PublicKey {
        PublicKey(self.0.verifying_key())
    }

    /// The file for `body`: a line with the signature, then the body as it is.
    pub fn sign(&self, body: &str) -> String {
        let signature = self.0.sign(&message(body));
        format!("{MARK}{}\n{body}", STANDARD.encode(signature.to_bytes()))
    }
}

/// The public half of an organization's key, which a computer pins when it joins.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PublicKey(VerifyingKey);

impl PublicKey {
    pub fn read(text: &str) -> Option<Self> {
        decoded(text).and_then(|bytes| VerifyingKey::from_bytes(&bytes).ok().map(Self))
    }

    pub fn text(&self) -> String {
        STANDARD.encode(self.0.to_bytes())
    }

    /// A short fingerprint to compare keys by eye.
    pub fn id(&self) -> String {
        fingerprint(&self.0.to_bytes())
    }

    pub(crate) fn verify(&self, signed: &Signed) -> Result<(), Error> {
        self.0
            .verify_strict(&message(signed.body), &signed.signature)
            .map_err(|_| Error::Tampered)
    }
}

/// A signed file split into its signature and the body it signs.
pub(crate) struct Signed<'a> {
    signature: Signature,
    pub body: &'a str,
}

impl<'a> Signed<'a> {
    pub fn open(text: &'a str) -> Result<Self, Error> {
        let (first, body) = text.split_once('\n').ok_or(Error::Unsigned)?;
        let signature = first
            .strip_prefix(MARK)
            .and_then(decoded::<64>)
            .ok_or(Error::Unsigned)?;
        Ok(Self {
            signature: Signature::from_bytes(&signature),
            body,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_changed_body_or_another_key_fails() {
        let key = Key::generate();
        let file = key.sign("[organization]\nname = \"Acme\"\n");
        let signed = Signed::open(&file).unwrap();
        assert_eq!(key.public().verify(&signed), Ok(()));
        assert_eq!(
            Key::generate().public().verify(&signed),
            Err(Error::Tampered)
        );
        let changed = file.replace("Acme", "Acne");
        assert_eq!(
            key.public().verify(&Signed::open(&changed).unwrap()),
            Err(Error::Tampered)
        );
        assert!(matches!(
            Signed::open("[organization]\nname = \"Acme\"\n"),
            Err(Error::Unsigned)
        ));
        let again = Key::read(&key.text()).unwrap();
        assert_eq!(again.public(), key.public());
        assert_eq!(PublicKey::read(&key.public().text()), Some(key.public()));
    }
}
