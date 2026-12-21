use std::path::PathBuf;
use std::process::Command;

use anyhow::{Context, Result, ensure};
use luft_variant::Channel;
use serde_json::Value;

use super::{Args, REPOSITORY};

pub(super) fn running(space_mib: u64) -> Result<Args> {
    let output = Command::new("/usr/bin/bootc")
        .args(["status", "--format=json"])
        .output()?;
    ensure!(
        output.status.success(),
        "Cannot determine the running system"
    );
    let host: Value = serde_json::from_slice(&output.stdout)?;
    ensure!(
        host.pointer("/status/staged").is_none_or(Value::is_null),
        "Restart to finish the pending update first"
    );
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
    Ok(Args {
        mount: PathBuf::from("/sysroot"),
        digest: digest.to_owned(),
        tag: tag.to_owned(),
        space_mib,
    })
}
