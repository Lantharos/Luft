use std::process::{Command, Stdio};

use anyhow::{Context, Result, bail, ensure};
use luft_variant::Channel;
use serde_json::Value;

use super::{Obstacle, REPOSITORY};

/// The version that's running, which is also the one that moves to the new partition.
pub(super) struct Running {
    pub tag: String,
    pub digest: String,
}

pub(super) fn running() -> Result<Running> {
    let output = Command::new("/usr/bin/bootc")
        .args(["status", "--format=json"])
        .stderr(Stdio::inherit())
        .output()?;
    ensure!(
        output.status.success(),
        "Cannot determine the running system"
    );
    let host: Value = serde_json::from_slice(&output.stdout)?;
    if !host.pointer("/status/staged").is_none_or(Value::is_null) {
        bail!(Obstacle::Update);
    }
    let booted = host
        .pointer("/status/booted/image")
        .context("Missing booted image")?;
    let reference = booted
        .pointer("/image/image")
        .and_then(Value::as_str)
        .context("Missing booted image reference")?;
    ensure!(
        booted.pointer("/image/transport").and_then(Value::as_str) == Some("registry")
            && host.pointer("/spec/image/image").and_then(Value::as_str) == Some(reference)
            && Channel::of(reference) == Some(Channel::Nightly),
        "Expected a running Luft nightly on its selected channel"
    );
    let tag = reference
        .strip_prefix(REPOSITORY)
        .and_then(|suffix| suffix.strip_prefix(':'))
        .context("Unexpected nightly repository")?;
    let digest = booted
        .get("imageDigest")
        .and_then(Value::as_str)
        .context("Missing booted manifest digest")?;
    Ok(Running {
        tag: tag.to_owned(),
        digest: digest.to_owned(),
    })
}
