use luft_i18n::t;
use luft_signature::{PublicKey, Signature};

use crate::L10N;

pub const ISO_KEY: &str = include_str!("../../keys/luft-iso.pub");

pub const POINTER_KEY: &str = include_str!("../../keys/meet-update.pub");

/// What follows a file's name in the names of its signature's two halves, each one a file
/// OpenSSL can check.
pub const HALVES: [&str; 2] = ["ed25519.sig", "ml-dsa-65.sig"];

fn signed(key: &str, message: &str, [ed25519, ml_dsa]: &[Vec<u8>; 2]) -> Option<bool> {
    let signature = Signature::from_parts(ed25519, ml_dsa)?;
    Some(PublicKey::read(key)?.verify(message.as_bytes(), &signature))
}

pub fn verify_pointer(key: &str, pointer: &str, halves: &[Vec<u8>; 2]) -> Result<(), String> {
    match signed(key, pointer, halves) {
        Some(true) => Ok(()),
        _ => Err(t!(L10N, "live-pointer-not-signed")),
    }
}

pub fn verify(key: &str, checksum: &str, halves: &[Vec<u8>; 2], iso: &str) -> Result<(), String> {
    match signed(key, checksum, halves) {
        None => return Err(t!(L10N, "live-signature-unreadable", iso = iso)),
        Some(false) => return Err(t!(L10N, "live-signature-wrong-key", iso = iso)),
        Some(true) => {}
    }
    let named = checksum.split_whitespace().nth(1).unwrap_or_default();
    if named != iso {
        return Err(t!(
            L10N,
            "live-signature-other-iso",
            signed = named,
            iso = iso
        ));
    }
    Ok(())
}

#[cfg(test)]
pub mod signed {
    use luft_signature::{ED25519_SIGNATURE, SecretKey};

    pub const CHECKSUM: &str =
        "abababababababababababababababababababababababababababababababab  luft-nightly.iso\n";

    pub struct Signer(SecretKey);

    impl Signer {
        pub fn new() -> Self {
            Self(SecretKey::generate())
        }

        pub fn key(&self) -> String {
            self.0.public().text()
        }

        pub fn halves(&self, message: &str) -> [Vec<u8>; 2] {
            let signature = self.0.sign(message.as_bytes());
            let (ed25519, ml_dsa) = signature.as_bytes().split_at(ED25519_SIGNATURE);
            [ed25519.to_vec(), ml_dsa.to_vec()]
        }
    }
}

#[cfg(test)]
mod tests {
    use super::signed::{CHECKSUM, Signer};
    use super::*;

    #[test]
    fn a_checksum_counts_only_when_signed_for_that_iso() {
        let signer = Signer::new();
        let halves = signer.halves(CHECKSUM);
        let key = signer.key();
        assert_eq!(verify(&key, CHECKSUM, &halves, "luft-nightly.iso"), Ok(()));
        assert!(verify(&key, CHECKSUM, &halves, "luft-latest.iso").is_err());
        let changed = CHECKSUM.replacen('a', "c", 1);
        assert!(verify(&key, &changed, &halves, "luft-nightly.iso").is_err());
    }

    #[test]
    fn a_checksum_with_either_half_of_its_signature_from_another_key_is_refused() {
        let (signer, forger) = (Signer::new(), Signer::new());
        let [ed25519, ml_dsa] = signer.halves(CHECKSUM);
        let [forged_ed25519, forged_ml_dsa] = forger.halves(CHECKSUM);
        let key = signer.key();
        for halves in [[ed25519, forged_ml_dsa], [forged_ed25519, ml_dsa]] {
            assert!(verify(&key, CHECKSUM, &halves, "luft-nightly.iso").is_err());
        }
    }
}
