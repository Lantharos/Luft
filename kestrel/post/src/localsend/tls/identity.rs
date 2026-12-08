use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;

use rcgen::{CertificateParams, DistinguishedName, DnType, KeyPair, PKCS_ECDSA_P384_SHA384};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer};
use sha2::{Digest, Sha256};

const CERTIFICATE: &str = "certificate.der";
const KEY: &str = "key.der";

pub struct Identity {
    pub certificate: CertificateDer<'static>,
    key: PrivatePkcs8KeyDer<'static>,
    pub fingerprint: String,
}

impl Identity {
    pub fn load_or_create(folder: &Path) -> io::Result<Self> {
        let (certificate, key) = match (
            fs::read(folder.join(CERTIFICATE)),
            fs::read(folder.join(KEY)),
        ) {
            (Ok(certificate), Ok(key)) if is_p384(&key) => (certificate, key),
            _ => create(folder)?,
        };
        Ok(Self {
            fingerprint: fingerprint(&certificate),
            certificate: CertificateDer::from(certificate),
            key: PrivatePkcs8KeyDer::from(key),
        })
    }

    pub fn key(&self) -> PrivateKeyDer<'static> {
        PrivateKeyDer::Pkcs8(self.key.clone_key())
    }
}

pub fn fingerprint(certificate: &[u8]) -> String {
    Sha256::digest(certificate)
        .iter()
        .map(|byte| format!("{byte:02X}"))
        .collect()
}

fn is_p384(key: &[u8]) -> bool {
    KeyPair::try_from(key).is_ok_and(|key| key.is_compatible(&PKCS_ECDSA_P384_SHA384))
}

fn create(folder: &Path) -> io::Result<(Vec<u8>, Vec<u8>)> {
    let invalid = |error: rcgen::Error| io::Error::new(io::ErrorKind::InvalidData, error);
    let key = KeyPair::generate_for(&PKCS_ECDSA_P384_SHA384).map_err(invalid)?;
    let mut params = CertificateParams::new(Vec::<String>::new()).map_err(invalid)?;
    params.distinguished_name = DistinguishedName::new();
    params.distinguished_name.push(DnType::CommonName, "Post");
    let certificate = params.self_signed(&key).map_err(invalid)?.der().to_vec();
    let key = key.serialize_der();
    fs::create_dir_all(folder)?;
    write_private(&folder.join(KEY), &key)?;
    write_private(&folder.join(CERTIFICATE), &certificate)?;
    Ok((certificate, key))
}

fn write_private(path: &Path, contents: &[u8]) -> io::Result<()> {
    let mut file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)?;
    file.write_all(contents)?;
    file.sync_all()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_same_identity_across_starts() {
        let folder = tempfile::tempdir().unwrap();
        let first = Identity::load_or_create(folder.path()).unwrap();
        let again = Identity::load_or_create(folder.path()).unwrap();
        assert_eq!(first.fingerprint, again.fingerprint);
        assert_eq!(first.fingerprint, fingerprint(&again.certificate));
        assert_eq!(first.fingerprint.len(), 64);
    }

    #[test]
    fn replaces_a_p256_identity_with_a_p384_one() {
        let folder = tempfile::tempdir().unwrap();
        let old = KeyPair::generate_for(&rcgen::PKCS_ECDSA_P256_SHA256).unwrap();
        let mut params = CertificateParams::new(Vec::<String>::new()).unwrap();
        params.distinguished_name.push(DnType::CommonName, "Post");
        fs::write(
            folder.path().join(CERTIFICATE),
            params.self_signed(&old).unwrap().der(),
        )
        .unwrap();
        fs::write(folder.path().join(KEY), old.serialize_der()).unwrap();
        let identity = Identity::load_or_create(folder.path()).unwrap();
        assert!(is_p384(identity.key.secret_pkcs8_der()));
    }
}
