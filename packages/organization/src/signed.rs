use luft_signature::{SecretKey, Signature};
use sha2::{Digest, Sha256};

use crate::Error;

const MARK: &str = "# luft-signature: ";
const CONTEXT: &[u8] = b"luft-organization\0";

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
pub struct Key(SecretKey);

impl Key {
    pub fn generate() -> Self {
        Self(SecretKey::generate())
    }

    pub fn read(text: &str) -> Option<Self> {
        SecretKey::read(text).map(Self)
    }

    pub fn text(&self) -> String {
        self.0.text()
    }

    pub fn public(&self) -> PublicKey {
        PublicKey(self.0.public())
    }

    /// The file for `body`: a line with the signature, then the body as it is.
    pub fn sign(&self, body: &str) -> String {
        format!("{MARK}{}\n{body}", self.0.sign(&message(body)).text())
    }
}

/// The public half of an organization's key, which a computer pins when it joins.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PublicKey(luft_signature::PublicKey);

impl PublicKey {
    pub fn read(text: &str) -> Option<Self> {
        luft_signature::PublicKey::read(text).map(Self)
    }

    pub fn text(&self) -> String {
        self.0.text()
    }

    /// A short fingerprint to compare keys by eye.
    pub fn id(&self) -> String {
        fingerprint(self.0.as_bytes())
    }

    pub(crate) fn verify(&self, signed: &Signed) -> Result<(), Error> {
        self.0
            .verify(&message(signed.body), &signed.signature)
            .then_some(())
            .ok_or(Error::Tampered)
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
            .and_then(Signature::read)
            .ok_or(Error::Unsigned)?;
        Ok(Self { signature, body })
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

    #[test]
    fn breaking_one_of_the_two_algorithms_signs_nothing() {
        let seed = [7; 64];
        let key = Key(SecretKey::from_seed(seed));
        for half in [0..32, 32..64] {
            let mut stolen = [0xee; 64];
            stolen[half.clone()].copy_from_slice(&seed[half]);
            let file = Key(SecretKey::from_seed(stolen)).sign("[organization]\nname = \"Acme\"\n");
            assert_eq!(
                key.public().verify(&Signed::open(&file).unwrap()),
                Err(Error::Tampered)
            );
        }
    }
}
