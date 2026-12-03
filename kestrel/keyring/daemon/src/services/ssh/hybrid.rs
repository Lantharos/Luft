//! ssh-mldsa44-ed25519: ML-DSA-44 and Ed25519 signing together, as OpenSSH
//! 10.6 defines it after draft-ietf-lamps-pq-composite-sigs. The private key
//! is the ML-DSA seed followed by the Ed25519 seed.

use ed25519_dalek::{Signer, SigningKey as Ed25519Key};
use luft_keyring_vault::Secret;
use sha2::{Digest, Sha512};
use zeroize::Zeroizing;

use super::ml_dsa::{self, SEED};
use super::wire::Writer;

pub const NAME: &str = "ssh-mldsa44-ed25519";
const PREFIX: &[u8] = b"CompositeAlgorithmSignatures2025";
const LABEL: &[u8] = b"COMPSIG-MLDSA44-Ed25519-SHA512";
pub const PRIVATE: usize = 2 * SEED;

struct Seeds {
    ml_dsa: Zeroizing<[u8; SEED]>,
    ed25519: Zeroizing<[u8; SEED]>,
}

fn seeds(private: &[u8]) -> Option<Seeds> {
    (private.len() == PRIVATE).then_some(())?;
    let (ml_dsa, ed25519) = private.split_at(SEED);
    Some(Seeds {
        ml_dsa: Zeroizing::new(ml_dsa.try_into().ok()?),
        ed25519: Zeroizing::new(ed25519.try_into().ok()?),
    })
}

pub fn public(private: &[u8]) -> Option<Vec<u8>> {
    let seeds = seeds(private)?;
    let mut both = ml_dsa::public(&seeds.ml_dsa);
    both.extend_from_slice(
        Ed25519Key::from_bytes(&seeds.ed25519)
            .verifying_key()
            .as_bytes(),
    );
    Some(
        Writer::default()
            .string(NAME.as_bytes())
            .string(&both)
            .bytes,
    )
}

pub fn generate() -> (Vec<u8>, Secret) {
    let mut private = Zeroizing::new([0; PRIVATE]);
    getrandom::fill(&mut *private).expect("the kernel's random generator is always available");
    let public = public(&*private).expect("a fresh key has both seeds");
    (public, Secret::copy_of(&*private))
}

pub fn sign(private: &[u8], data: &[u8]) -> Option<Vec<u8>> {
    let seeds = seeds(private)?;
    let message = [PREFIX, LABEL, &[0], &Sha512::digest(data)].concat();
    let mut both = ml_dsa::sign(&seeds.ml_dsa, &message, LABEL)?;
    both.extend_from_slice(
        &Ed25519Key::from_bytes(&seeds.ed25519)
            .sign(&message)
            .to_bytes(),
    );
    Some(
        Writer::default()
            .string(NAME.as_bytes())
            .string(&both)
            .bytes,
    )
}

#[cfg(test)]
mod tests {
    use super::super::wire::Reader;
    use super::*;

    #[test]
    fn signs_as_opensshs_composite_scheme() {
        let (public, private) = generate();
        let data = b"session identifier and user auth request";
        let signed = sign(private.expose(), data).unwrap();

        let mut blob = Reader::new(&public);
        assert_eq!(blob.string(), Some(NAME.as_bytes()));
        let (ml_dsa_public, ed25519_public) = blob.string().unwrap().split_at(1312);
        let mut answer = Reader::new(&signed);
        assert_eq!(answer.string(), Some(NAME.as_bytes()));
        let (ml_dsa_signature, ed25519_signature) =
            answer.string().unwrap().split_at(ml_dsa::SIGNATURE);

        let message = [PREFIX, LABEL, &[0], &Sha512::digest(data)].concat();
        assert!(ml_dsa::verifies(
            ml_dsa_public,
            &message,
            LABEL,
            ml_dsa_signature
        ));
        ed25519_dalek::VerifyingKey::try_from(ed25519_public)
            .unwrap()
            .verify_strict(
                &message,
                &ed25519_dalek::Signature::from_slice(ed25519_signature).unwrap(),
            )
            .unwrap();
    }
}
