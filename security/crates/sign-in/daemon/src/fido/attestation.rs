use std::path::{Path, PathBuf};
use std::time::SystemTime;

use luft_policy::SignInPolicy;
use luft_sign_in_certificates::chain;
use luft_sign_in_certificates::models::{self, Model};
use x509_cert::Certificate;
use x509_cert::der::Decode;
use x509_cert::der::asn1::OctetString;
use x509_cert::der::oid::ObjectIdentifier;

use crate::store::SecurityKey;
use luft_fido::model;

const FIDO_AAGUID: ObjectIdentifier = ObjectIdentifier::new_unwrap("1.3.6.1.4.1.45724.1.1.4");

#[derive(Debug, PartialEq, Eq)]
pub enum Refusal {
    Unverified,
    Compromised,
}

/// Who may vouch for the model of a security key, when the organization asks keys to prove it:
/// the makers the FIDO Alliance lists for each model, and the organization's own authorities.
pub struct Trust {
    models: PathBuf,
    roots: Vec<Certificate>,
}

impl Trust {
    pub fn of(policy: &SignInPolicy) -> Option<Self> {
        policy.key_attestation.then(|| {
            Self::with(
                Path::new(models::FOLDER),
                policy.key_attestation_roots.iter().flatten(),
            )
        })
    }

    fn with<'a>(models: &Path, roots: impl Iterator<Item = &'a String>) -> Self {
        Self {
            models: models.to_owned(),
            roots: roots.filter_map(|root| chain::parse_pem(root)).collect(),
        }
    }

    /// Checks the certificates a new key of `model` proved itself with, its own first, and
    /// gives the SHA-256 of its own to remember it by.
    pub fn check(&self, model: Option<&str>, attestation: &[Vec<u8>]) -> Result<String, Refusal> {
        let (Some(model), Some(own)) = (model, attestation.first()) else {
            return Err(Refusal::Unverified);
        };
        let certificates: Vec<Certificate> = attestation
            .iter()
            .map(|der| chain::parse(der))
            .collect::<Option<_>>()
            .ok_or(Refusal::Unverified)?;
        if !names_model(&certificates[0], model) {
            return Err(Refusal::Unverified);
        }
        let fingerprint = chain::fingerprint(own);
        let listed = Model::of(&self.models, model);
        if listed
            .as_ref()
            .is_some_and(|listed| listed.refuses(&fingerprint))
        {
            return Err(Refusal::Compromised);
        }
        let mut anchors = listed.map(|listed| listed.anchors()).unwrap_or_default();
        anchors.extend(self.roots.iter().cloned());
        if chain::leads_to(&certificates, &anchors, SystemTime::now()) {
            Ok(fingerprint)
        } else {
            Err(Refusal::Unverified)
        }
    }

    /// Whether `key` proved its model when it was added, and nothing found out since refuses it.
    pub fn still_trusts(&self, key: &SecurityKey) -> bool {
        key.attestation.as_ref().is_some_and(|fingerprint| {
            !key.model
                .as_deref()
                .and_then(|model| Model::of(&self.models, model))
                .is_some_and(|listed| listed.refuses(fingerprint))
        })
    }
}

/// Whether the certificate names `expected` as the AAGUID it was made for.
fn names_model(certificate: &Certificate, expected: &str) -> bool {
    let mut aaguids = certificate
        .tbs_certificate()
        .extensions()
        .into_iter()
        .flatten()
        .filter(|extension| extension.extn_id == FIDO_AAGUID)
        .peekable();
    aaguids.peek().is_some()
        && aaguids.all(|extension| {
            OctetString::from_der(extension.extn_value.as_bytes())
                .ok()
                .and_then(|aaguid| model(aaguid.as_bytes()))
                .is_some_and(|named| named.eq_ignore_ascii_case(expected))
        })
}

#[cfg(test)]
mod tests {
    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;
    use x509_cert::der::DecodePem;

    use super::*;

    const MODEL: &str = "4c554654-0000-4000-8000-000000000001";
    const OTHER_MODEL: &str = "4c554654-0000-4000-8000-000000000002";
    const ROOT: &str = include_str!("fixtures/root.pem");
    const INTERMEDIATE: &str = include_str!("fixtures/intermediate.pem");
    const KEY: &str = include_str!("fixtures/key.pem");
    const SELF_SIGNED: &str = include_str!("fixtures/self-signed.pem");

    fn der(pem: &str) -> Vec<u8> {
        use x509_cert::der::Encode;
        Certificate::from_pem(pem).unwrap().to_der().unwrap()
    }

    fn listed(folder: &Path, model: &str, root: &str, refused: bool) {
        Model {
            roots: vec![STANDARD.encode(der(root))],
            refused,
            refused_certificates: Vec::new(),
        }
        .save(folder, model)
        .unwrap();
    }

    fn proof() -> Vec<Vec<u8>> {
        vec![der(KEY), der(INTERMEDIATE)]
    }

    #[test]
    fn a_key_whose_chain_leads_to_its_makers_root_proves_its_model() {
        let folder = tempfile::tempdir().unwrap();
        listed(folder.path(), MODEL, ROOT, false);
        let trust = Trust::with(folder.path(), [].iter());
        assert_eq!(
            trust.check(Some(MODEL), &proof()),
            Ok(chain::fingerprint(&der(KEY)))
        );
        assert_eq!(trust.check(Some(MODEL), &[]), Err(Refusal::Unverified));
        assert_eq!(
            trust.check(Some(MODEL), &[der(KEY)]),
            Err(Refusal::Unverified)
        );
    }

    #[test]
    fn unknown_and_self_made_chains_prove_nothing_unless_the_organization_vouches() {
        let folder = tempfile::tempdir().unwrap();
        let alone = Trust::with(folder.path(), [].iter());
        listed(folder.path(), MODEL, ROOT, false);
        assert_eq!(
            alone.check(Some(MODEL), &[der(SELF_SIGNED)]),
            Err(Refusal::Unverified)
        );
        listed(folder.path(), MODEL, SELF_SIGNED, false);
        assert_eq!(alone.check(Some(MODEL), &proof()), Err(Refusal::Unverified));
        let roots = [ROOT.to_owned()];
        let organization = Trust::with(folder.path(), roots.iter());
        assert!(organization.check(Some(MODEL), &proof()).is_ok());
    }

    #[test]
    fn a_certificate_made_for_another_model_proves_nothing() {
        let folder = tempfile::tempdir().unwrap();
        listed(folder.path(), OTHER_MODEL, ROOT, false);
        let trust = Trust::with(folder.path(), [].iter());
        assert_eq!(
            trust.check(Some(OTHER_MODEL), &proof()),
            Err(Refusal::Unverified)
        );
    }

    #[test]
    fn compromised_models_are_refused_when_added_and_afterwards() {
        let folder = tempfile::tempdir().unwrap();
        let roots = [ROOT.to_owned()];
        let trust = Trust::with(folder.path(), roots.iter());
        let fingerprint = trust.check(Some(MODEL), &proof()).unwrap();
        let mut key = crate::store::tests::key("k");
        key.model = Some(MODEL.into());
        key.attestation = Some(fingerprint);
        assert!(trust.still_trusts(&key));
        listed(folder.path(), MODEL, ROOT, true);
        assert_eq!(
            trust.check(Some(MODEL), &proof()),
            Err(Refusal::Compromised)
        );
        assert!(!trust.still_trusts(&key));
        key.attestation = None;
        listed(folder.path(), MODEL, ROOT, false);
        assert!(!trust.still_trusts(&key));
    }
}
