use std::time::SystemTime;

use sha2::{Digest, Sha256, Sha384, Sha512};
use x509_cert::Certificate;
use x509_cert::der::{Decode, DecodePem, Encode};
use x509_cert::ext::pkix::{BasicConstraints, KeyUsage, KeyUsages};
use x509_cert::spki::DecodePublicKey;

const RSA_SHA256: &str = "1.2.840.113549.1.1.11";
const RSA_SHA384: &str = "1.2.840.113549.1.1.12";
const RSA_SHA512: &str = "1.2.840.113549.1.1.13";
const ECDSA_SHA256: &str = "1.2.840.10045.4.3.2";
const ECDSA_SHA384: &str = "1.2.840.10045.4.3.3";
const ECDSA_SHA512: &str = "1.2.840.10045.4.3.4";

/// How a signature was made, as a certificate's algorithm names it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Signing {
    RsaSha256,
    RsaSha384,
    RsaSha512,
    EcdsaSha256,
    EcdsaSha384,
    EcdsaSha512,
}

impl Signing {
    fn of(oid: &str) -> Option<Self> {
        Some(match oid {
            RSA_SHA256 => Self::RsaSha256,
            RSA_SHA384 => Self::RsaSha384,
            RSA_SHA512 => Self::RsaSha512,
            ECDSA_SHA256 => Self::EcdsaSha256,
            ECDSA_SHA384 => Self::EcdsaSha384,
            ECDSA_SHA512 => Self::EcdsaSha512,
            _ => return None,
        })
    }

    fn digest(self, signed: &[u8]) -> Vec<u8> {
        match self {
            Self::RsaSha256 | Self::EcdsaSha256 => Sha256::digest(signed).to_vec(),
            Self::RsaSha384 | Self::EcdsaSha384 => Sha384::digest(signed).to_vec(),
            Self::RsaSha512 | Self::EcdsaSha512 => Sha512::digest(signed).to_vec(),
        }
    }
}

/// The public half of the key in a certificate, for checking what it signed.
pub enum Key {
    Rsa(rsa::PublicKey),
    P256(p256::PublicKey),
    P384(p384::PublicKey),
}

impl Key {
    pub fn of(certificate: &Certificate) -> Option<Self> {
        let spki = certificate
            .tbs_certificate()
            .subject_public_key_info()
            .to_der()
            .ok()?;
        rsa::PublicKey::from_public_key_der(&spki)
            .map(Self::Rsa)
            .or_else(|_| p256::PublicKey::from_public_key_der(&spki).map(Self::P256))
            .or_else(|_| p384::PublicKey::from_public_key_der(&spki).map(Self::P384))
            .ok()
    }

    /// Whether `signature` is this key's over `signed`: PKCS #1 v1.5 for RSA, DER-encoded
    /// ECDSA otherwise.
    pub fn signed(&self, signing: Signing, signed: &[u8], signature: &[u8]) -> bool {
        use rsa::signature::hazmat::PrehashVerifier;
        let digest = signing.digest(signed);
        let rsa = |key: &rsa::PublicKey| {
            let padding = match signing {
                Signing::RsaSha256 => rsa::Pkcs1v15Sign::new::<Sha256>(),
                Signing::RsaSha384 => rsa::Pkcs1v15Sign::new::<Sha384>(),
                Signing::RsaSha512 => rsa::Pkcs1v15Sign::new::<Sha512>(),
                _ => return false,
            };
            key.verify(padding, &digest, signature).is_ok()
        };
        let ecdsa = matches!(
            signing,
            Signing::EcdsaSha256 | Signing::EcdsaSha384 | Signing::EcdsaSha512
        );
        match self {
            Self::Rsa(key) => rsa(key),
            Self::P256(key) => {
                ecdsa
                    && p256::ecdsa::Signature::from_der(signature).is_ok_and(|signature| {
                        p256::ecdsa::VerifyingKey::from(key)
                            .verify_prehash(&digest, &signature)
                            .is_ok()
                    })
            }
            Self::P384(key) => {
                ecdsa
                    && p384::ecdsa::Signature::from_der(signature).is_ok_and(|signature| {
                        p384::ecdsa::VerifyingKey::from(key)
                            .verify_prehash(&digest, &signature)
                            .is_ok()
                    })
            }
        }
    }
}

pub fn parse(der: &[u8]) -> Option<Certificate> {
    Certificate::from_der(der).ok()
}

pub fn parse_pem(pem: &str) -> Option<Certificate> {
    Certificate::from_pem(pem.trim()).ok()
}

/// Whether `authority` signed `certificate`, and names itself as its issuer.
pub fn signed_by(certificate: &Certificate, authority: &Certificate) -> bool {
    let tbs = certificate.tbs_certificate();
    let (Some(key), Ok(signed), Some(signature), Some(signing)) = (
        Key::of(authority),
        tbs.to_der(),
        certificate.signature().as_bytes(),
        Signing::of(&certificate.signature_algorithm().oid.to_string()),
    ) else {
        return false;
    };
    tbs.issuer() == authority.tbs_certificate().subject() && key.signed(signing, &signed, signature)
}

pub fn current(certificate: &Certificate, now: SystemTime) -> bool {
    let validity = certificate.tbs_certificate().validity();
    validity.not_before.to_system_time() <= now && now <= validity.not_after.to_system_time()
}

pub fn is_authority(certificate: &Certificate) -> bool {
    let tbs = certificate.tbs_certificate();
    let is_ca = matches!(
        tbs.get_extension::<BasicConstraints>(),
        Ok(Some((_, BasicConstraints { ca: true, .. })))
    );
    if !is_ca {
        return false;
    }
    match tbs.get_extension::<KeyUsage>() {
        Ok(Some((_, usage))) => usage.0.contains(KeyUsages::KeyCertSign),
        Ok(None) => true,
        Err(_) => false,
    }
}

fn path_len_allows(certificate: &Certificate, intermediate_below: usize) -> bool {
    match certificate
        .tbs_certificate()
        .get_extension::<BasicConstraints>()
    {
        Ok(Some((
            _,
            BasicConstraints {
                path_len_constraint: Some(limit),
                ..
            },
        ))) => intermediate_below <= usize::from(limit),
        Ok(_) => true,
        Err(_) => false,
    }
}

/// Whether `chain`, its first certificate the one that signed and each after it the one that
/// signed the one before, leads to one of `anchors` while every link is current at `now`.
/// Anchors are trusted as they are, and may stand anywhere in the chain.
pub fn leads_to(chain: &[Certificate], anchors: &[Certificate], now: SystemTime) -> bool {
    let Some(first) = chain.first() else {
        return false;
    };
    if is_authority(first) {
        return false;
    }
    for (index, certificate) in chain.iter().enumerate() {
        if anchors.contains(certificate) {
            return true;
        }
        if !current(certificate, now) {
            return false;
        }
        if index > 0 && (!is_authority(certificate) || !path_len_allows(certificate, index - 1)) {
            return false;
        }
        if anchors
            .iter()
            .any(|anchor| signed_by(certificate, anchor) && path_len_allows(anchor, index))
        {
            return true;
        }
        match chain.get(index + 1) {
            Some(next) if signed_by(certificate, next) => {}
            _ => return false,
        }
    }
    false
}

pub fn fingerprint(der: &[u8]) -> String {
    Sha256::digest(der)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
