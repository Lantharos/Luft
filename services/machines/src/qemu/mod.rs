pub mod args;
pub mod balloon;
pub mod input;
pub mod process;
pub mod qmp;
pub mod run;
pub mod screen;

use std::path::Path;

use anyhow::{Context, Result, bail};

async fn qemu_img(arguments: &[&str]) -> Result<String> {
    let output = tokio::process::Command::new("qemu-img")
        .args(arguments)
        .output()
        .await
        .context("qemu-img isn't installed")?;
    if !output.status.success() {
        bail!(
            "qemu-img {} failed: {}",
            arguments[0],
            String::from_utf8_lossy(&output.stderr).trim()
        );
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

pub async fn blank(disk: &Path, gigabytes: u32) -> Result<()> {
    qemu_img(&[
        "create",
        "-q",
        "-f",
        "qcow2",
        "-o",
        "cluster_size=128k,extended_l2=on",
        &disk.to_string_lossy(),
        &format!("{gigabytes}G"),
    ])
    .await
    .map(drop)
}

/// A drive that starts as `backing` and keeps only what changes.
pub async fn overlay(disk: &Path, backing: &Path) -> Result<()> {
    qemu_img(&[
        "create",
        "-q",
        "-f",
        "qcow2",
        "-o",
        "cluster_size=128k,extended_l2=on",
        "-b",
        &backing.to_string_lossy(),
        "-F",
        "qcow2",
        &disk.to_string_lossy(),
    ])
    .await
    .map(drop)
}

/// Points a drive at another backing drive with the same contents.
pub async fn rebase(disk: &Path, backing: &Path) -> Result<()> {
    qemu_img(&[
        "rebase",
        "-u",
        "-b",
        &backing.to_string_lossy(),
        "-F",
        "qcow2",
        &disk.to_string_lossy(),
    ])
    .await
    .map(drop)
}

/// The drive a drive grows from, if any.
pub async fn backing(disk: &Path) -> Result<Option<String>> {
    let info: serde_json::Value = serde_json::from_str(
        &qemu_img(&["info", "--output=json", "-U", &disk.to_string_lossy()]).await?,
    )?;
    Ok(info["full-backing-filename"].as_str().map(str::to_owned))
}
