use std::iter::{once, successors};
use std::path::Path;

use anyhow::{Context, Result, ensure};
use serde_json::{Value, json};

const SYSTEM: &str = "/etc/containers/policy.json";
const SIGNATURE_CHECKS: [&str; 2] = ["sigstoreSigned", "signedBy"];

/// Writes a policy to `at` that accepts images from `reference` only when they carry the
/// signatures updates require of it, and refuses everything else.
pub fn write_strict(reference: &str, at: &Path) -> Result<()> {
    let policy = strict(&system()?, reference)?;
    std::fs::write(at, serde_json::to_vec(&policy)?)?;
    Ok(())
}

/// Whether updates only take `reference` with a signature, going by the containers policy.
pub fn requires_signature(reference: &str) -> Result<bool> {
    Ok(strict(&system()?, reference).is_ok())
}

fn system() -> Result<Value> {
    let text =
        std::fs::read_to_string(SYSTEM).with_context(|| format!("Couldn't read {SYSTEM}"))?;
    Ok(serde_json::from_str(&text)?)
}

pub fn strict(system: &Value, reference: &str) -> Result<Value> {
    let rules = &system["transports"]["docker"];
    let scope = scopes(reference)
        .find(|scope| rules.get(scope).is_some())
        .with_context(|| format!("Updates don't check the signatures of {reference}"))?;
    let requirements = rules[scope]
        .as_array()
        .map(Vec::as_slice)
        .unwrap_or_default();
    ensure!(
        !requirements.is_empty()
            && requirements.iter().all(|requirement| {
                requirement["type"]
                    .as_str()
                    .is_some_and(|kind| SIGNATURE_CHECKS.contains(&kind))
            }),
        "Updates don't require {reference} to be signed"
    );
    Ok(json!({
        "default": [{"type": "reject"}],
        "transports": {"docker": {scope: requirements}},
    }))
}

fn scopes(reference: &str) -> impl Iterator<Item = &str> {
    let without_digest = reference
        .split_once('@')
        .map_or(reference, |(base, _)| base);
    let repository = without_digest
        .rsplit_once(':')
        .filter(|(_, tag)| !tag.contains('/'))
        .map_or(without_digest, |(repository, _)| repository);
    once(reference)
        .chain(successors(Some(repository), |scope| {
            scope.rsplit_once('/').map(|(parent, _)| parent)
        }))
        .chain(once(""))
}

#[cfg(test)]
mod tests {
    use super::*;

    const LUFT: &str = r#"{"default": [{"type": "insecureAcceptAnything"}], "transports": {"docker": {
        "ghcr.io/lantharos/luft": [{"type": "sigstoreSigned", "keyPath": "/usr/share/pki/containers/luft.pub", "signedIdentity": {"type": "matchRepository"}}],
        "registry.example/open": [{"type": "insecureAcceptAnything"}],
        "registry.example": [{"type": "signedBy", "keyType": "GPGKeys", "keyPath": "/etc/pki/example.gpg"}]
    }}}"#;

    fn system() -> Value {
        serde_json::from_str(LUFT).unwrap()
    }

    #[test]
    fn keeps_only_the_signatures_updates_check_and_refuses_the_rest() {
        let policy = strict(&system(), "ghcr.io/lantharos/luft:1-nightly-nvidia").unwrap();
        assert_eq!(policy["default"], json!([{"type": "reject"}]));
        let docker = policy["transports"]["docker"].as_object().unwrap();
        assert_eq!(
            docker.keys().collect::<Vec<_>>(),
            ["ghcr.io/lantharos/luft"]
        );
        assert_eq!(
            docker["ghcr.io/lantharos/luft"],
            system()["transports"]["docker"]["ghcr.io/lantharos/luft"]
        );
    }

    #[test]
    fn a_registry_wide_rule_covers_its_repositories() {
        let policy = strict(&system(), "registry.example/acme/luft:1").unwrap();
        assert!(policy["transports"]["docker"]["registry.example"].is_array());
    }

    #[test]
    fn digest_pinned_references_match_their_repository_rule() {
        let policy = strict(
            &system(),
            "ghcr.io/lantharos/luft@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        )
        .unwrap();
        let docker = policy["transports"]["docker"].as_object().unwrap();
        assert_eq!(
            docker.keys().collect::<Vec<_>>(),
            ["ghcr.io/lantharos/luft"]
        );
    }

    #[test]
    fn images_updates_take_unsigned_are_never_downloaded() {
        assert!(strict(&system(), "registry.example/open:1").is_err());
        assert!(strict(&system(), "quay.io/someone/luft:1").is_err());
    }
}
