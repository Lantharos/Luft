use std::fs;
use std::io;
use std::path::Path;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde::{Deserialize, Serialize};
use x509_cert::Certificate;

use crate::chain;

/// Where the image keeps one file per model of security key, named by its AAGUID.
pub const FOLDER: &str = "/usr/share/luft-sign-in/key-models";

/// What the FIDO Alliance says about one model of security key: the authorities whose
/// certificates prove a key is that model, and whether it's known to be unsafe.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub struct Model {
    /// Root certificates, DER in base64.
    pub roots: Vec<String>,
    /// Whether the whole model is revoked or its keys can be broken into.
    pub refused: bool,
    /// The SHA-256 of attestation certificates whose private key leaked, while the rest of
    /// the model is fine.
    pub refused_certificates: Vec<String>,
}

impl Model {
    pub fn of(folder: &Path, aaguid: &str) -> Option<Self> {
        let text = fs::read(folder.join(format!("{}.json", aaguid.to_ascii_lowercase()))).ok()?;
        serde_json::from_slice(&text).ok()
    }

    pub fn save(&self, folder: &Path, aaguid: &str) -> io::Result<()> {
        fs::write(
            folder.join(format!("{}.json", aaguid.to_ascii_lowercase())),
            serde_json::to_vec(self).map_err(io::Error::other)?,
        )
    }

    pub fn anchors(&self) -> Vec<Certificate> {
        self.roots
            .iter()
            .filter_map(|root| STANDARD.decode(root).ok())
            .filter_map(|der| chain::parse(&der))
            .collect()
    }

    /// Whether a key of this model that proved itself with the attestation certificate whose
    /// SHA-256 is `certificate` may be trusted.
    pub fn refuses(&self, certificate: &str) -> bool {
        self.refused
            || self
                .refused_certificates
                .iter()
                .any(|refused| refused.eq_ignore_ascii_case(certificate))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn models_are_found_by_aaguid_in_any_case() {
        let folder = tempfile::tempdir().unwrap();
        let model = Model {
            roots: vec!["AAAA".into()],
            refused: false,
            refused_certificates: vec!["ab".into()],
        };
        model
            .save(folder.path(), "CB69481E-8FF7-4039-93EC-0A2729A154A8")
            .unwrap();
        let found = Model::of(folder.path(), "cb69481e-8ff7-4039-93ec-0a2729a154a8").unwrap();
        assert_eq!(found, model);
        assert!(found.refuses("AB"));
        assert!(!found.refuses("cd"));
    }
}
