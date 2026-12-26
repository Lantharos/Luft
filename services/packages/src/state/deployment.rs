use std::fs;
use std::path::Path;
use std::process::Command;

use anyhow::{Context, Result};
use serde_json::Value;

use luft_command::run;

const REPOSITORY: &str = "/sysroot/composefs";
const SLOTS: [&str; 3] = ["booted", "staged", "rollback"];
const UPDATER: [&str; 4] = [
    "com.lantharos.Updater1",
    "/com/lantharos/Updater1",
    "com.lantharos.Updater1",
    "Status",
];

/// The digests of the versions that can start on the computer: the running one, one staged to
/// start next and the one to go back to. The updater knows them, since bootc keeps the state of
/// others that can't start any more.
pub fn all() -> Result<Vec<String>> {
    let answer = run(Command::new("busctl")
        .args(["--json=short", "call"])
        .args(UPDATER))
    .context("Listing the versions on this computer")?;
    versions(&answer).context("The updater listed no versions")
}

fn versions(answer: &[u8]) -> Option<Vec<String>> {
    let answer: Value = serde_json::from_slice(answer).ok()?;
    let status: Value = serde_json::from_str(answer.pointer("/data/0")?.as_str()?).ok()?;
    let versions: Vec<String> = SLOTS
        .iter()
        .filter_map(|slot| {
            status
                .pointer(&format!("/host/status/{slot}/composefs/verity"))?
                .as_str()
        })
        .map(str::to_owned)
        .collect();
    (!versions.is_empty()).then_some(versions)
}

/// The digest of the running system, which has to be a sealed one.
pub fn running() -> Result<String> {
    booted().context("System packages need a sealed Luft system.")
}

/// The digest of the running system, from the command line the startup image was sealed with.
pub fn booted() -> Option<String> {
    let command_line = fs::read_to_string("/proc/cmdline").ok()?;
    command_line
        .split_whitespace()
        .find_map(|argument| argument.strip_prefix("composefs.digest="))
        .and_then(|value| value.split_once(':'))
        .map(|(_, digest)| digest.to_owned())
}

/// Mounts the deployment's system read-only at `at`, checking every file against its digest
/// like the startup image does.
pub fn mount(digest: &str, at: &Path) -> Result<()> {
    run(Command::new("bootc")
        .args([
            "internals",
            "cfs",
            "--repo",
            REPOSITORY,
            "mount",
            "--fuse",
            "no",
            digest,
        ])
        .arg(at))
    .with_context(|| format!("Mounting the system {digest}"))
    .map(drop)
}
