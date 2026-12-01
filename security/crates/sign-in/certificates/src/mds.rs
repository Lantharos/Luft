use std::collections::BTreeMap;
use std::time::SystemTime;

use base64::Engine;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use serde::Deserialize;
use x509_cert::Certificate;
use x509_cert::ext::pkix::SubjectAltName;
use x509_cert::ext::pkix::name::GeneralName;

use crate::chain::{self, Key, Signing};
use crate::models::Model;

/// The name the FIDO Alliance's Metadata Service signs its blob as.
pub const SIGNER: &str = "mds.fidoalliance.org";
const KEY_COMPROMISE: &str = "ATTESTATION_KEY_COMPROMISE";
const REFUSED: [&str; 5] = [
    "REVOKED",
    KEY_COMPROMISE,
    "USER_VERIFICATION_BYPASS",
    "USER_KEY_REMOTE_COMPROMISE",
    "USER_KEY_PHYSICAL_COMPROMISE",
];

#[derive(Deserialize)]
struct Header {
    alg: String,
    x5c: Vec<String>,
}

#[derive(Deserialize)]
struct Payload {
    no: u64,
    entries: Vec<Entry>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Entry {
    aaguid: Option<String>,
    metadata_statement: Option<Statement>,
    #[serde(default)]
    status_reports: Vec<Report>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Statement {
    #[serde(default)]
    attestation_root_certificates: Vec<String>,
}

#[derive(Deserialize)]
struct Report {
    status: String,
    certificate: Option<String>,
}

/// What a Metadata Service blob says about each model of FIDO2 key, by AAGUID.
pub struct Blob {
    pub number: u64,
    pub models: BTreeMap<String, Model>,
}

fn decoded(part: &str) -> Result<Vec<u8>, String> {
    URL_SAFE_NO_PAD
        .decode(part)
        .map_err(|error| format!("the blob isn't base64url: {error}"))
}

fn names_signer(certificate: &Certificate) -> bool {
    matches!(
        certificate.tbs_certificate().get_extension::<SubjectAltName>(),
        Ok(Some((_, SubjectAltName(names)))) if names.iter().any(|name| matches!(name, GeneralName::DnsName(dns) if dns.as_str() == SIGNER))
    )
}

/// Reads a Metadata Service blob, a JWT, after checking that the Metadata Service signed it
/// with a certificate `root` vouches for at `now`.
pub fn read(jwt: &str, root: &Certificate, now: SystemTime) -> Result<Blob, String> {
    let mut parts = jwt.trim().split('.');
    let (Some(header), Some(payload), Some(signature), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return Err("the blob isn't a JWT".into());
    };
    let decoded_header: Header = serde_json::from_slice(&decoded(header)?)
        .map_err(|error| format!("the blob's header doesn't read: {error}"))?;
    if decoded_header.alg != "RS256" {
        return Err(format!("the blob is signed with {}", decoded_header.alg));
    }
    let chain: Vec<Certificate> = decoded_header
        .x5c
        .iter()
        .map(|der| STANDARD.decode(der).ok().and_then(|der| chain::parse(&der)))
        .collect::<Option<_>>()
        .ok_or("the blob's certificates don't read")?;
    if !chain::leads_to(&chain, std::slice::from_ref(root), now) {
        return Err("the blob's certificates don't lead to the FIDO Alliance's root".into());
    }
    if !names_signer(&chain[0]) {
        return Err(format!("the blob isn't signed as {SIGNER}"));
    }
    let signed = format!("{header}.{payload}");
    let signature = decoded(signature)?;
    if !Key::of(&chain[0])
        .is_some_and(|key| key.signed(Signing::RsaSha256, signed.as_bytes(), &signature))
    {
        return Err("the blob's signature doesn't check out".into());
    }
    let payload: Payload = serde_json::from_slice(&decoded(payload)?)
        .map_err(|error| format!("the blob's entries don't read: {error}"))?;
    Ok(Blob {
        number: payload.no,
        models: models(payload.entries),
    })
}

fn models(entries: Vec<Entry>) -> BTreeMap<String, Model> {
    let mut models = BTreeMap::<String, Model>::new();
    for entry in entries {
        let Some(aaguid) = entry.aaguid else {
            continue;
        };
        let model = models.entry(aaguid.to_ascii_lowercase()).or_default();
        model.roots.extend(
            entry
                .metadata_statement
                .map(|statement| statement.attestation_root_certificates)
                .unwrap_or_default(),
        );
        for report in entry
            .status_reports
            .into_iter()
            .filter(|report| REFUSED.contains(&report.status.as_str()))
        {
            let leaked = report
                .certificate
                .filter(|_| report.status == KEY_COMPROMISE)
                .and_then(|certificate| STANDARD.decode(certificate).ok());
            match leaked {
                Some(der) => model.refused_certificates.push(chain::fingerprint(&der)),
                None => model.refused = true,
            }
        }
    }
    models
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROOT: &str = include_str!("fixtures/metadata-root.pem");
    const FIDO_ROOT: &str = include_str!("../data/fido-root.pem");
    const SIGNED: &str = include_str!("fixtures/signed.jwt");
    const OTHER_SIGNER: &str = include_str!("fixtures/other-signer.jwt");

    fn root(pem: &str) -> Certificate {
        chain::parse_pem(pem).unwrap()
    }

    #[test]
    fn only_a_blob_the_metadata_service_signed_under_the_root_reads() {
        let now = SystemTime::now();
        let blob = read(SIGNED, &root(ROOT), now).unwrap();
        assert_eq!(blob.number, 7);
        assert_eq!(
            blob.models["4c554654-0000-4000-8000-000000000001"].roots,
            ["Um9vdA=="]
        );
        assert!(read(SIGNED, &root(FIDO_ROOT), now).is_err());
        assert!(read(OTHER_SIGNER, &root(ROOT), now).is_err());
        let mut parts: Vec<String> = SIGNED.trim().split('.').map(str::to_owned).collect();
        parts[1] = URL_SAFE_NO_PAD.encode(br#"{"no":8,"entries":[]}"#);
        assert!(read(&parts.join("."), &root(ROOT), now).is_err());
    }

    fn entries(json: &str) -> BTreeMap<String, Model> {
        models(serde_json::from_str(json).unwrap())
    }

    #[test]
    fn revoked_and_broken_models_are_refused_and_leaked_certificates_alone_are_listed() {
        let found = entries(
            r#"[
                {"aaguid": "AAAAAAAA-0000-0000-0000-000000000001",
                 "metadataStatement": {"attestationRootCertificates": ["Um9vdA=="]},
                 "statusReports": [{"status": "FIDO_CERTIFIED_L1"}]},
                {"aaguid": "aaaaaaaa-0000-0000-0000-000000000002",
                 "statusReports": [{"status": "FIDO_CERTIFIED"}, {"status": "REVOKED"}]},
                {"aaguid": "aaaaaaaa-0000-0000-0000-000000000003",
                 "statusReports": [{"status": "ATTESTATION_KEY_COMPROMISE", "certificate": "TGVha2Vk"}]},
                {"aaguid": "aaaaaaaa-0000-0000-0000-000000000004",
                 "statusReports": [{"status": "USER_VERIFICATION_BYPASS"}]},
                {"aaid": "4e4e#4005",
                 "statusReports": [{"status": "REVOKED"}]}
            ]"#,
        );
        assert_eq!(found.len(), 4);
        let fine = &found["aaaaaaaa-0000-0000-0000-000000000001"];
        assert_eq!(fine.roots, ["Um9vdA=="]);
        assert!(!fine.refused);
        assert!(found["aaaaaaaa-0000-0000-0000-000000000002"].refused);
        let leaked = &found["aaaaaaaa-0000-0000-0000-000000000003"];
        assert!(!leaked.refused);
        assert!(leaked.refuses(&chain::fingerprint(b"Leaked")));
        assert!(found["aaaaaaaa-0000-0000-0000-000000000004"].refused);
    }
}
